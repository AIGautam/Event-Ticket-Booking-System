import { beforeEach, describe, expect, it } from 'vitest';
import { type Ctx, makeAdmin, registerUser, setup } from './helpers.js';

let ctx: Ctx;
let user: string;

beforeEach(async () => {
  ctx = setup();
  const admin = (await makeAdmin(ctx)).auth;
  user = (await registerUser(ctx)).auth;
  const events = [
    ['A', 'Rock Night', 'City Arena', 'Music', '2030-02-01T18:00:00Z', 50],
    ['B', 'Jazz Evening', 'Blue Hall', 'Music', '2030-03-15T19:00:00Z', 25],
    ['C', 'Tech Summit', 'City Convention Centre', 'Conference', '2030-04-20T09:00:00Z', 120.5],
    ['D', '100% Comedy', 'Blue Hall', 'Comedy', '2030-05-05T20:00:00Z', 0],
  ] as const;
  for (const [eventCode, name, venue, category, startsAt, price] of events) {
    await ctx.api
      .post('/api/events')
      .set('Authorization', admin)
      .send({ eventCode, name, venue, category, startsAt, price, availableSeats: 10 });
  }
});

const search = (query: Record<string, string>) =>
  ctx.api.get('/api/events/search').query(query).set('Authorization', user);
const codes = async (query: Record<string, string>) =>
  (await search(query)).body.map((e: { eventCode: string }) => e.eventCode);

describe('GET /api/events/search', () => {
  it('requires a token', async () => {
    expect((await ctx.api.get('/api/events/search')).status).toBe(401);
  });

  it('returns all upcoming events when no filter is given', async () => {
    expect(await codes({})).toEqual(['A', 'B', 'C', 'D']);
  });

  it.each<[string, Record<string, string>, string[]]>([
    ['name (partial, any case)', { name: 'jAzZ' }, ['B']],
    ['venue (partial)', { venue: 'city' }, ['A', 'C']],
    ['category (whole value, any case)', { category: 'music' }, ['A', 'B']],
    ['start date', { from: '2030-03-15' }, ['B', 'C', 'D']],
    ['end date, including that whole day', { to: '2030-03-15' }, ['A', 'B']],
    ['date-time range', { from: '2030-03-01T00:00:00Z', to: '2030-04-30T00:00:00Z' }, ['B', 'C']],
    ['minimum price', { minPrice: '50' }, ['A', 'C']],
    ['price range, inclusive', { minPrice: '0', maxPrice: '25' }, ['B', 'D']],
    ['several filters together', { venue: 'blue', category: 'Music' }, ['B']],
    ['wildcard characters literally', { name: '%' }, ['D']],
    ['SQL-looking text safely', { name: "' OR 1=1 --" }, []],
  ])('filters by %s', async (_label, query, expected) => {
    expect(await codes(query)).toEqual(expected);
  });

  it('hides started events unless includePast is true', async () => {
    ctx.setNow('2030-03-01T00:00:00Z');
    expect(await codes({})).toEqual(['B', 'C', 'D']);
    expect(await codes({ includePast: 'true' })).toEqual(['A', 'B', 'C', 'D']);
  });

  it.each<[string, Record<string, string>]>([
    ['a bad date', { from: 'tomorrow' }],
    ['a bad price', { minPrice: 'cheap' }],
    ['a reversed price range', { minPrice: '100', maxPrice: '10' }],
    ['a reversed date range', { from: '2030-05-01', to: '2030-04-01' }],
  ])('rejects %s', async (_label, query) => {
    const res = await search(query);
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });
});
