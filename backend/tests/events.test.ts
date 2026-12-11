import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Ctx, JWT_SECRET, makeAdmin, registerUser, setup } from './helpers.js';

const concert = {
  eventCode: 'ROCK-2030',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'Music',
  startsAt: '2030-03-01T18:30:00.000Z',
  price: 49.5,
  availableSeats: 100,
};

let ctx: Ctx;
let admin: string;
let user: string;

beforeEach(async () => {
  ctx = setup();
  admin = (await makeAdmin(ctx)).auth;
  user = (await registerUser(ctx)).auth;
});

const create = (body: object = concert, auth = admin) =>
  ctx.api.post('/api/events').set('Authorization', auth).send(body);

describe('permissions', () => {
  it.each([
    ['get', '/api/events'],
    ['post', '/api/events'],
    ['put', '/api/events/1'],
    ['delete', '/api/events/1'],
  ] as const)('%s %s requires a token', async (method, url) => {
    const res = await ctx.api[method](url);
    expect(res.status).toBe(401);
  });

  it.each([
    ['post', '/api/events'],
    ['put', '/api/events/1'],
    ['delete', '/api/events/1'],
  ] as const)('%s %s is forbidden for normal users', async (method, url) => {
    const res = await ctx.api[method](url).set('Authorization', user).send(concert);
    expect(res.status).toBe(403);
  });

  it('rejects a token signed with another secret', async () => {
    const forged = jwt.sign({ role: 'admin' }, 'another-secret', { subject: '1' });
    const res = await create(concert, `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  it('takes the role from the database, not from the token claim', async () => {
    const claimsAdmin = jwt.sign({ role: 'admin' }, JWT_SECRET, { subject: '2' });
    const res = await create(concert, `Bearer ${claimsAdmin}`);
    expect(res.status).toBe(403);
  });
});

describe('creating and listing events', () => {
  it('creates an event with every required field', async () => {
    const res = await create();
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(Number), ...concert });
  });

  it('lists only upcoming events, soonest first', async () => {
    await create({ ...concert, eventCode: 'LATE', startsAt: '2030-05-01T10:00:00.000Z' });
    await create({ ...concert, eventCode: 'SOON', startsAt: '2030-02-01T10:00:00.000Z' });
    ctx.setNow('2030-02-02T00:00:00.000Z');
    await create({ ...concert, eventCode: 'MID', startsAt: '2030-04-01T10:00:00.000Z' });

    const res = await ctx.api.get('/api/events').set('Authorization', user);
    expect(res.status).toBe(200);
    expect(res.body.map((e: { eventCode: string }) => e.eventCode)).toEqual(['MID', 'LATE']);
  });

  it.each([
    ['blank name', { name: ' ' }],
    ['missing venue', { venue: undefined }],
    ['blank category', { category: '' }],
    ['blank event code', { eventCode: '' }],
    ['unparseable date', { startsAt: 'soon' }],
    ['date without a time zone', { startsAt: '2030-03-01T18:30:00' }],
    ['impossible date', { startsAt: '2030-02-30T18:30:00Z' }],
    ['past date', { startsAt: '2029-01-01T00:00:00Z' }],
    ['negative price', { price: -1 }],
    ['price with three decimals', { price: 9.999 }],
    ['price as text', { price: '10' }],
    ['fractional seats', { availableSeats: 1.5 }],
    ['negative seats', { availableSeats: -1 }],
  ])('rejects %s', async (_label, patch) => {
    const res = await create({ ...concert, ...patch });
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });
});

describe('unique event codes', () => {
  it('rejects a duplicate code on create, ignoring case and spaces', async () => {
    await create();
    const res = await create({ ...concert, eventCode: '  rock-2030 ' });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/event code/i);
  });

  it('rejects changing a code to one used by another event', async () => {
    await create();
    const other = await create({ ...concert, eventCode: 'JAZZ' });
    const res = await ctx.api
      .put(`/api/events/${other.body.id}`)
      .set('Authorization', admin)
      .send({ ...concert, eventCode: 'ROCK-2030' });
    expect(res.status).toBe(409);
  });

  it('lets an event keep its own code when updated', async () => {
    const created = await create();
    const res = await ctx.api
      .put(`/api/events/${created.body.id}`)
      .set('Authorization', admin)
      .send({ ...concert, name: 'Renamed' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Renamed');
  });
});

describe('updating and deleting', () => {
  it('keeps the seat count when an update omits it', async () => {
    const created = await create();
    const { availableSeats: _omitted, ...details } = concert;
    const res = await ctx.api.put(`/api/events/${created.body.id}`).set('Authorization', admin).send(details);
    expect(res.status).toBe(200);
    expect(res.body.availableSeats).toBe(100);
  });

  it('returns 404 for an unknown or malformed id', async () => {
    for (const id of ['999', 'abc']) {
      const put = await ctx.api.put(`/api/events/${id}`).set('Authorization', admin).send(concert);
      const del = await ctx.api.delete(`/api/events/${id}`).set('Authorization', admin);
      expect([put.status, del.status]).toEqual([404, 404]);
    }
  });

  it('deletes an event and frees its code', async () => {
    const created = await create();
    const res = await ctx.api.delete(`/api/events/${created.body.id}`).set('Authorization', admin);
    expect(res.status).toBe(204);
    const list = await ctx.api.get('/api/events').set('Authorization', user);
    expect(list.body).toEqual([]);
    expect((await create()).status).toBe(201);
  });
});
