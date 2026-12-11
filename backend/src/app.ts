import bcrypt from 'bcryptjs';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import type { DatabaseSync } from 'node:sqlite';

export interface AppDeps {
  db: DatabaseSync;
  jwtSecret: string;
  now?: () => Date;
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: 'user' | 'admin';
}

interface EventRow {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  starts_at: string;
  price_cents: number;
  available_seats: number;
}

const ISO_WITH_ZONE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

function parseInstant(value: unknown): string | null {
  const match = typeof value === 'string' ? ISO_WITH_ZONE.exec(value) : null;
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // Date() silently rolls 30 February into March, so check the calendar day separately.
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) return null;
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const toEvent = (row: EventRow) => ({
  id: row.id,
  eventCode: row.event_code,
  name: row.name,
  venue: row.venue,
  category: row.category,
  startsAt: row.starts_at,
  price: row.price_cents / 100,
  availableSeats: row.available_seats,
});

const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= 1_000_000;

function parseEvent(body: Record<string, unknown>) {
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

/** Accepts YYYY-MM-DD (taken as a whole UTC day) or a full date-time with a time zone. */
function parseBound(value: string, edge: 'start' | 'end'): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return parseInstant(`${value}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}Z`);
  }
  return parseInstant(value);
}

function buildSearch(query: Record<string, unknown>, nowIso: string) {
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

export function createApp({ db, jwtSecret, now = () => new Date() }: AppDeps) {
  const app = express();
  app.use(express.json());

  const session = (user: UserRow) => ({
    token: jwt.sign({ role: user.role }, jwtSecret, { subject: String(user.id), expiresIn: '8h' }),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
  const findByEmail = (email: string) =>
    db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined;

  app.post('/api/auth/register', async (req, res) => {
    const { name, email, password } = req.body ?? {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!cleanName || cleanName.length > 100) {
      return void res.status(400).json({ error: 'Name is required (up to 100 characters)' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return void res.status(400).json({ error: 'A valid email is required' });
    }
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
      return void res.status(400).json({ error: 'Password must be 8 to 72 characters' });
    }
    const hash = await bcrypt.hash(password, 10);
    if (findByEmail(cleanEmail)) {
      return void res.status(409).json({ error: 'That email is already registered' });
    }
    db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(cleanName, cleanEmail, hash);
    res.status(201).json(session(findByEmail(cleanEmail)!));
  });

  app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    const user = typeof email === 'string' ? findByEmail(email.trim().toLowerCase()) : undefined;
    if (!user || typeof password !== 'string' || !(await bcrypt.compare(password, user.password_hash))) {
      return void res.status(401).json({ error: 'Invalid email or password' });
    }
    res.json(session(user));
  });

  const authenticate: RequestHandler = (req, res, next) => {
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    try {
      if (scheme !== 'Bearer' || !token) throw new Error('missing token');
      const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(payload.sub)) as UserRow | undefined;
      if (!user) throw new Error('unknown user');
      res.locals.user = user;
      next();
    } catch {
      res.status(401).json({ error: 'Please log in to continue' });
    }
  };
  const adminOnly: RequestHandler = (_req, res, next) => {
    if (res.locals.user.role !== 'admin') return void res.status(403).json({ error: 'Admin access is required' });
    next();
  };

  const findEvent = (id: unknown) =>
    db.prepare('SELECT * FROM events WHERE id = ? AND deleted_at IS NULL').get(Number(id) || 0) as EventRow | undefined;
  const codeTaken = (code: string, exceptId = 0) =>
    db.prepare('SELECT 1 FROM events WHERE event_code = ? AND id <> ? AND deleted_at IS NULL').get(code, exceptId) !==
    undefined;

  app.get('/api/events', authenticate, (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM events WHERE deleted_at IS NULL AND starts_at > ? ORDER BY starts_at, id')
      .all(now().toISOString()) as unknown as EventRow[];
    res.json(rows.map(toEvent));
  });

  app.get('/api/events/search', authenticate, (req, res) => {
    const { sql, params, error } = buildSearch(req.query, now().toISOString());
    if (!sql) return void res.status(400).json({ error });
    res.json((db.prepare(sql).all(...params) as unknown as EventRow[]).map(toEvent));
  });

  app.post('/api/events', authenticate, adminOnly, (req, res) => {
    const { value, error } = parseEvent(req.body ?? {});
    if (!value) return void res.status(400).json({ error });
    if (value.availableSeats === undefined) return void res.status(400).json({ error: 'availableSeats is required' });
    if (value.startsAt <= now().toISOString()) {
      return void res.status(400).json({ error: 'startsAt must be in the future' });
    }
    if (codeTaken(value.eventCode)) return void res.status(409).json({ error: 'That event code is already in use' });
    const { lastInsertRowid } = db
      .prepare(
        `INSERT INTO events (event_code, name, venue, category, starts_at, price_cents, available_seats)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(value.eventCode, value.name, value.venue, value.category, value.startsAt, value.priceCents, value.availableSeats);
    res.status(201).json(toEvent(findEvent(lastInsertRowid)!));
  });

  app.put('/api/events/:id', authenticate, adminOnly, (req, res) => {
    const existing = findEvent(req.params.id);
    if (!existing) return void res.status(404).json({ error: 'Event not found' });
    const { value, error } = parseEvent(req.body ?? {});
    if (!value) return void res.status(400).json({ error });
    if (value.startsAt !== existing.starts_at && value.startsAt <= now().toISOString()) {
      return void res.status(400).json({ error: 'A new start time must be in the future' });
    }
    if (codeTaken(value.eventCode, existing.id)) {
      return void res.status(409).json({ error: 'That event code is already in use' });
    }
    db.prepare(
      `UPDATE events SET event_code = ?, name = ?, venue = ?, category = ?, starts_at = ?, price_cents = ?,
       available_seats = ? WHERE id = ?`,
    ).run(
      value.eventCode, value.name, value.venue, value.category, value.startsAt, value.priceCents,
      value.availableSeats ?? existing.available_seats, existing.id,
    );
    res.json(toEvent(findEvent(existing.id)!));
  });

  app.delete('/api/events/:id', authenticate, adminOnly, (req, res) => {
    const existing = findEvent(req.params.id);
    if (!existing) return void res.status(404).json({ error: 'Event not found' });
    db.prepare('UPDATE events SET deleted_at = ? WHERE id = ?').run(now().toISOString(), existing.id);
    res.status(204).end();
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = typeof err.status === 'number' ? err.status : 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong' : 'Invalid request body' });
  };
  app.use(onError);

  return app;
}
