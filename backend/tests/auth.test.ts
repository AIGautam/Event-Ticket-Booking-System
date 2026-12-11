import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { JWT_SECRET, registerUser, setup } from './helpers.js';

const valid = { name: 'Asha', email: 'asha@example.com', password: 'password123' };

describe('POST /api/auth/register', () => {
  it('creates a user with the "user" role and returns a JWT', async () => {
    const { api } = setup();
    const res = await api.post('/api/auth/register').send(valid);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: 'Asha', email: 'asha@example.com', role: 'user' });
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(jwt.verify(res.body.token, JWT_SECRET)).toMatchObject({ sub: String(res.body.user.id) });
  });

  it('ignores a role supplied by the client', async () => {
    const { api } = setup();
    const res = await api.post('/api/auth/register').send({ ...valid, role: 'admin' });
    expect(res.body.user.role).toBe('user');
  });

  it('never stores the plain-text password', async () => {
    const { api, db } = setup();
    await api.post('/api/auth/register').send(valid);
    const row = db.prepare('SELECT password_hash FROM users').get() as { password_hash: string };
    expect(row.password_hash).not.toContain('password123');
  });

  it('rejects an email that is already registered, ignoring case', async () => {
    const { api } = setup();
    await api.post('/api/auth/register').send(valid);
    const res = await api.post('/api/auth/register').send({ ...valid, email: 'ASHA@example.com' });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already registered/i);
  });

  it.each([
    ['missing name', { ...valid, name: '  ' }],
    ['invalid email', { ...valid, email: 'nope' }],
    ['short password', { ...valid, password: 'short' }],
    ['password over 72 bytes', { ...valid, password: 'x'.repeat(73) }],
  ])('rejects %s', async (_label, body) => {
    const { api } = setup();
    const res = await api.post('/api/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });
});

describe('POST /api/auth/login', () => {
  it('returns a JWT for correct credentials', async () => {
    const ctx = setup();
    await registerUser(ctx);
    const res = await ctx.api
      .post('/api/auth/login')
      .send({ email: 'user@example.com', password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
  });

  it.each([
    ['a wrong password', 'user@example.com', 'wrong-password'],
    ['an unknown email', 'ghost@example.com', 'password123'],
  ])('rejects %s with the same message', async (_label, email, password) => {
    const ctx = setup();
    await registerUser(ctx);
    const res = await ctx.api.post('/api/auth/login').send({ email, password });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  it('answers malformed JSON with a 400 JSON error', async () => {
    const { api } = setup();
    const res = await api.post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });
});
