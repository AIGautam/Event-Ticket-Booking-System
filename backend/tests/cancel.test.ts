import { beforeEach, describe, expect, it } from 'vitest';
import { type Ctx, createEvent, makeAdmin, registerUser, sampleEvent, seatsLeft, setup } from './helpers.js';

let ctx: Ctx;
let admin: string;
let owner: string;
let eventId: number;
let bookingId: number;

beforeEach(async () => {
  ctx = setup();
  admin = (await makeAdmin(ctx)).auth;
  owner = (await registerUser(ctx)).auth;
  eventId = (await createEvent(ctx, admin)).id;
  const res = await ctx.api.post(`/api/events/${eventId}/book`).set('Authorization', owner).send({ tickets: 2 });
  bookingId = res.body.id;
});

const cancel = (auth = owner, id = bookingId) =>
  ctx.api.post(`/api/bookings/${id}/cancel`).set('Authorization', auth);
const mine = (auth = owner) => ctx.api.get('/api/bookings/me').set('Authorization', auth);

describe('GET /api/bookings/me', () => {
  it('lists the current user’s bookings with event details', async () => {
    const res = await mine();
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      expect.objectContaining({
        id: bookingId,
        tickets: 2,
        status: 'confirmed',
        event: expect.objectContaining({ id: eventId, name: 'Sample Show', startsAt: sampleEvent.startsAt }),
      }),
    ]);
  });

  it('does not show other users’ bookings', async () => {
    const other = (await registerUser(ctx, 'other@example.com')).auth;
    expect((await mine(other)).body).toEqual([]);
  });

  it('keeps the price paid after the ticket price changes', async () => {
    await ctx.api
      .put(`/api/events/${eventId}`)
      .set('Authorization', admin)
      .send({ ...sampleEvent, price: 99, availableSeats: undefined });
    expect((await mine()).body[0].totalPrice).toBe(39.98);
  });

  it('requires a token', async () => {
    expect((await ctx.api.get('/api/bookings/me')).status).toBe(401);
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  it('marks the booking cancelled and restores the seats', async () => {
    const res = await cancel();
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
    expect(await seatsLeft(ctx, owner, eventId)).toBe(5);
  });

  it('only works once', async () => {
    await cancel();
    const res = await cancel();
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already cancelled/i);
    expect(await seatsLeft(ctx, owner, eventId)).toBe(5);
  });

  it('is refused for another user and for an admin', async () => {
    const other = (await registerUser(ctx, 'other@example.com')).auth;
    expect((await cancel(other)).status).toBe(403);
    expect((await cancel(admin)).status).toBe(403);
    expect(await seatsLeft(ctx, owner, eventId)).toBe(3);
  });

  it('is refused once the event has started', async () => {
    ctx.setNow(sampleEvent.startsAt);
    const res = await cancel();
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/started/i);
    expect(await seatsLeft(ctx, owner, eventId)).toBe(3);
  });

  it('returns 404 for an unknown booking and 401 without a token', async () => {
    expect((await cancel(owner, 999)).status).toBe(404);
    expect((await ctx.api.post(`/api/bookings/${bookingId}/cancel`)).status).toBe(401);
  });
});
