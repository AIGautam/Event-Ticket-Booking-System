import { beforeEach, describe, expect, it } from 'vitest';
import { type Ctx, createEvent, makeAdmin, NOW, registerUser, sampleEvent, seatsLeft, setup } from './helpers.js';

let ctx: Ctx;
let admin: string;
let user: string;
let eventId: number;

beforeEach(async () => {
  ctx = setup();
  admin = (await makeAdmin(ctx)).auth;
  user = (await registerUser(ctx)).auth;
  eventId = (await createEvent(ctx, admin)).id;
});

const book = (body: object, id = eventId) =>
  ctx.api.post(`/api/events/${id}/book`).set('Authorization', user).send(body);
const addSeats = (body: object, auth = admin, id = eventId) =>
  ctx.api.post(`/api/events/${id}/add-seats`).set('Authorization', auth).send(body);

describe('POST /api/events/:id/add-seats', () => {
  it('adds seats', async () => {
    const res = await addSeats({ seats: 50 });
    expect(res.status).toBe(200);
    expect(res.body.availableSeats).toBe(55);
  });

  it('is forbidden for normal users', async () => {
    expect((await addSeats({ seats: 50 }, user)).status).toBe(403);
    expect(await seatsLeft(ctx, user, eventId)).toBe(5);
  });

  it.each([0, -3, 1.5, '10', null])('rejects seats = %j', async (seats) => {
    expect((await addSeats({ seats })).status).toBe(400);
    expect(await seatsLeft(ctx, user, eventId)).toBe(5);
  });

  it('returns 404 for an unknown event', async () => {
    expect((await addSeats({ seats: 1 }, admin, 999)).status).toBe(404);
  });
});

describe('POST /api/events/:id/book', () => {
  it('stores the booking and reduces available seats', async () => {
    const res = await book({ tickets: 3 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      eventId,
      userId: 2,
      tickets: 3,
      totalPrice: 59.97,
      bookedAt: NOW.toISOString(),
      status: 'confirmed',
    });
    expect(await seatsLeft(ctx, user, eventId)).toBe(2);
  });

  it('allows booking exactly the remaining seats, then reports sold out', async () => {
    expect((await book({ tickets: 5 })).status).toBe(201);
    const res = await book({ tickets: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/sold out/i);
    expect(await seatsLeft(ctx, user, eventId)).toBe(0);
  });

  it.each([0, -1, 2.5, '2', null, undefined])('rejects tickets = %j and keeps the seats', async (tickets) => {
    const res = await book({ tickets });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/whole number/i);
    expect(await seatsLeft(ctx, user, eventId)).toBe(5);
  });

  it('rejects more tickets than available and keeps the seats', async () => {
    const res = await book({ tickets: 6 });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/only 5/i);
    expect(await seatsLeft(ctx, user, eventId)).toBe(5);
  });

  it.each([
    ['has just started', sampleEvent.startsAt],
    ['is in the past', '2030-06-01T00:00:00.000Z'],
  ])('rejects an event that %s', async (_label, time) => {
    ctx.setNow(time);
    const res = await book({ tickets: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/started/i);
    expect(await seatsLeft(ctx, user, eventId)).toBe(5);
  });

  it('requires a token and an existing event', async () => {
    expect((await ctx.api.post(`/api/events/${eventId}/book`).send({ tickets: 1 })).status).toBe(401);
    expect((await book({ tickets: 1 }, 999)).status).toBe(404);
  });

  it('never oversells under simultaneous requests', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => book({ tickets: 1 })));
    expect(results.filter((r) => r.status === 201)).toHaveLength(5);
    expect(await seatsLeft(ctx, user, eventId)).toBe(0);
  });
});

describe('events that have bookings', () => {
  const remove = () => ctx.api.delete(`/api/events/${eventId}`).set('Authorization', admin);

  it('cannot be deleted while upcoming with confirmed bookings', async () => {
    await book({ tickets: 1 });
    const res = await remove();
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/confirmed bookings/i);
  });

  it('can be deleted once over', async () => {
    await book({ tickets: 1 });
    ctx.setNow('2030-06-01T00:00:00.000Z');
    expect((await remove()).status).toBe(204);
  });

  it('can still have details corrected after starting', async () => {
    ctx.setNow('2030-06-01T00:00:00.000Z');
    const res = await ctx.api
      .put(`/api/events/${eventId}`)
      .set('Authorization', admin)
      .send({ ...sampleEvent, name: 'Corrected name' });
    expect(res.status).toBe(200);
  });
});
