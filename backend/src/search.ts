import { parseInstant } from './validation.js';

/** Accepts YYYY-MM-DD (taken as a whole UTC day) or a full date-time with a time zone. */
function parseBound(value: string, edge: 'start' | 'end'): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return parseInstant(`${value}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}Z`);
  }
  return parseInstant(value);
}

export function buildSearch(query: Record<string, unknown>, nowIso: string) {
  const where = ['deleted_at IS NULL'];
  const params: (string | number)[] = [];
  const get = (key: string) => (typeof query[key] === 'string' ? (query[key] as string).trim() : '');
  const add = (clause: string, param: string | number) => {
    where.push(clause);
    params.push(param);
  };

  if (get('includePast') !== 'true') add('starts_at > ?', nowIso);
  for (const column of ['name', 'venue'] as const) {
    const term = get(column).replace(/[\\%_]/g, '\\$&');
    if (term) add(`${column} LIKE ? ESCAPE '\\'`, `%${term}%`);
  }
  if (get('category')) add('category = ? COLLATE NOCASE', get('category'));

  const bounds: Record<string, string | number> = {};
  for (const [key, edge, clause] of [['from', 'start', 'starts_at >= ?'], ['to', 'end', 'starts_at <= ?']] as const) {
    if (!get(key)) continue;
    const instant = parseBound(get(key), edge);
    if (!instant) return { error: `${key} must be a date (YYYY-MM-DD) or a date-time with a time zone` };
    bounds[key] = instant;
    add(clause, instant);
  }
  for (const [key, clause] of [['minPrice', 'price_cents >= ?'], ['maxPrice', 'price_cents <= ?']] as const) {
    if (!get(key)) continue;
    const price = Number(get(key));
    if (!Number.isFinite(price) || price < 0) return { error: `${key} must be a number of 0 or more` };
    bounds[key] = price;
    add(clause, Math.round(price * 100));
  }
  if (bounds.from > bounds.to) return { error: 'from must not be after to' };
  if (bounds.minPrice > bounds.maxPrice) return { error: 'minPrice must not exceed maxPrice' };

  return { sql: `SELECT * FROM events WHERE ${where.join(' AND ')} ORDER BY starts_at, id`, params };
}
