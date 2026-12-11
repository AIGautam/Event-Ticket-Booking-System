const ISO_WITH_ZONE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export function parseInstant(value: unknown): string | null {
  const match = typeof value === 'string' ? ISO_WITH_ZONE.exec(value) : null;
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // Date() silently rolls 30 February into March, so check the calendar day separately.
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) return null;
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= 1_000_000;

export function parseEvent(body: Record<string, unknown>) {
  const text = (key: string) => (typeof body[key] === 'string' ? (body[key] as string).trim() : '');
  const fields = {
    eventCode: text('eventCode').toUpperCase(),
    name: text('name'),
    venue: text('venue'),
    category: text('category'),
  };
  for (const [key, value] of Object.entries(fields)) {
    if (!value || value.length > 200) return { error: `${key} is required (up to 200 characters)` };
  }
  const startsAt = parseInstant(body.startsAt);
  if (!startsAt) return { error: 'startsAt must be a date and time with a time zone, e.g. 2030-01-31T18:30:00Z' };
  const { price, availableSeats } = body;
  if (typeof price !== 'number' || !(price >= 0 && price <= 1_000_000) || Math.round(price * 100) / 100 !== price) {
    return { error: 'price must be a number from 0 with at most two decimals' };
  }
  if (availableSeats !== undefined && !isCount(availableSeats)) {
    return { error: 'availableSeats must be a whole number of 0 or more' };
  }
  return { value: { ...fields, startsAt, priceCents: Math.round(price * 100), availableSeats } };
}
