import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db.js';
import { seed } from '../src/seedData.js';
import { JWT_SECRET, NOW } from './helpers.js';

const admin = { email: 'admin@example.com', password: 'a-long-admin-password' };

describe('configuration', () => {
  it('refuses to start without a strong JWT secret', () => {
    expect(() => loadConfig({})).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
  });

  it('applies defaults', () => {
    expect(loadConfig({ JWT_SECRET })).toMatchObject({ port: 3001, databasePath: 'data/tickets.db' });
  });
});

describe('seeding', () => {
  it('creates a working admin account and demo events, only once', async () => {
    const db = createDb(':memory:');
    await seed(db, admin, NOW);
    await seed(db, admin, NOW);

    const api = request(createApp({ db, jwtSecret: JWT_SECRET, now: () => NOW }));
    const login = await api.post('/api/auth/login').send(admin);
    expect(login.body.user.role).toBe('admin');
    const events = await api.get('/api/events').set('Authorization', `Bearer ${login.body.token}`);
    expect(events.body).toHaveLength(6);
  });

  it('refuses a missing or weak admin password', async () => {
    await expect(seed(createDb(':memory:'), { ...admin, password: '' }, NOW)).rejects.toThrow(/ADMIN_PASSWORD/);
  });

  it('does not promote an existing normal account', async () => {
    const db = createDb(':memory:');
    const api = request(createApp({ db, jwtSecret: JWT_SECRET }));
    await api.post('/api/auth/register').send({ name: 'Squatter', ...admin });
    await expect(seed(db, admin, NOW)).rejects.toThrow(/already/);
  });
});

describe('persistence', () => {
  it('keeps data after the database is closed and reopened', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tickets-'));
    const file = join(dir, 'nested', 'tickets.db');
    const first = createDb(file);
    await seed(first, admin, NOW);
    first.close();

    const second = createDb(file);
    expect(second.prepare('SELECT COUNT(*) AS n FROM events').get()).toEqual({ n: 6 });
    second.close();
    rmSync(dir, { recursive: true, force: true });
  });
});
