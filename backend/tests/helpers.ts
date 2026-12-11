import request from 'supertest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db.js';

export const JWT_SECRET = 'test-secret-only-used-by-the-test-suite';
export const NOW = new Date('2030-01-10T12:00:00.000Z');

export function setup() {
  const db = createDb(':memory:');
  let current = NOW;
  const app = createApp({ db, jwtSecret: JWT_SECRET, now: () => current });
  return {
    app,
    db,
    api: request(app),
    setNow: (iso: string) => {
      current = new Date(iso);
    },
  };
}

export type Ctx = ReturnType<typeof setup>;

export async function registerUser(ctx: Ctx, email = 'user@example.com') {
  const res = await ctx.api
    .post('/api/auth/register')
    .send({ name: 'Test User', email, password: 'password123' });
  return { token: res.body.token as string, auth: `Bearer ${res.body.token}`, user: res.body.user };
}

export async function makeAdmin(ctx: Ctx, email = 'admin@example.com') {
  const account = await registerUser(ctx, email);
  ctx.db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
  return account;
}

export const sampleEvent = {
  eventCode: 'SHOW-1',
  name: 'Sample Show',
  venue: 'Main Hall',
  category: 'Theatre',
  startsAt: '2030-02-01T18:00:00.000Z',
  price: 19.99,
  availableSeats: 5,
};

export async function createEvent(ctx: Ctx, adminAuth: string, patch: object = {}) {
  const res = await ctx.api
    .post('/api/events')
    .set('Authorization', adminAuth)
    .send({ ...sampleEvent, ...patch });
  return res.body as typeof sampleEvent & { id: number };
}

export async function seatsLeft(ctx: Ctx, auth: string, id: number): Promise<number> {
  const res = await ctx.api.get('/api/events/search').query({ includePast: 'true' }).set('Authorization', auth);
  return res.body.find((e: { id: number }) => e.id === id).availableSeats;
}
