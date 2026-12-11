import { type RequestHandler, Router } from 'express';
import { toBooking } from './bookingRepository.js';
import { transaction } from './db.js';
import { eventRepository, toEvent } from './eventRepository.js';
import { buildSearch } from './search.js';
import type { AppDeps, BookingRow, EventRow, UserRow } from './types.js';
import { isCount, parseEvent } from './validation.js';

export function eventRouter({ db, now }: AppDeps, adminOnly: RequestHandler) {
  const router = Router();
  const { findEvent, codeTaken } = eventRepository(db);

  router.get('/', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM events WHERE deleted_at IS NULL AND starts_at > ? ORDER BY starts_at, id')
      .all(now().toISOString()) as unknown as EventRow[];
    res.json(rows.map(toEvent));
  });

  router.get('/search', (req, res) => {
    const { sql, params, error } = buildSearch(req.query, now().toISOString());
    if (!sql) return void res.status(400).json({ error });
    res.json((db.prepare(sql).all(...params) as unknown as EventRow[]).map(toEvent));
  });

  router.post('/', adminOnly, (req, res) => {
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

  router.put('/:id', adminOnly, (req, res) => {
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

  router.delete('/:id', adminOnly, (req, res) => {
    const existing = findEvent(req.params.id);
    if (!existing) return void res.status(404).json({ error: 'Event not found' });
    const confirmed = db
      .prepare("SELECT 1 FROM bookings WHERE event_id = ? AND status = 'confirmed'")
      .get(existing.id);
    if (confirmed && existing.starts_at > now().toISOString()) {
      return void res.status(409).json({ error: 'This upcoming event has confirmed bookings and cannot be deleted' });
    }
    db.prepare('UPDATE events SET deleted_at = ? WHERE id = ?').run(now().toISOString(), existing.id);
    res.status(204).end();
  });

  router.post('/:id/add-seats', adminOnly, (req, res) => {
    const seats: unknown = req.body?.seats;
    if (!isCount(seats) || seats < 1) {
      return void res.status(400).json({ error: 'seats must be a whole number of at least 1' });
    }
    const existing = findEvent(req.params.id);
    if (!existing) return void res.status(404).json({ error: 'Event not found' });
    if (!isCount(existing.available_seats + seats)) {
      return void res.status(400).json({ error: 'An event cannot have more than 1,000,000 available seats' });
    }
    db.prepare('UPDATE events SET available_seats = available_seats + ? WHERE id = ?').run(seats, existing.id);
    res.json(toEvent(findEvent(existing.id)!));
  });

  router.post('/:id/book', (req, res) => {
    const tickets: unknown = req.body?.tickets;
    if (!isCount(tickets) || tickets < 1) {
      return void res.status(400).json({ error: 'tickets must be a whole number of at least 1' });
    }
    const user = res.locals.user as UserRow;

    const outcome = transaction(db, () => {
      const event = findEvent(req.params.id);
      if (!event) return { status: 404, error: 'Event not found' };
      const bookedAt = now().toISOString();
      if (event.starts_at <= bookedAt) return { status: 409, error: 'This event has already started' };
      if (event.available_seats === 0) return { status: 409, error: 'This event is sold out' };
      if (tickets > event.available_seats) {
        return { status: 409, error: `Only ${event.available_seats} seat(s) are available` };
      }
      db.prepare('UPDATE events SET available_seats = available_seats - ? WHERE id = ?').run(tickets, event.id);
      const { lastInsertRowid } = db
        .prepare('INSERT INTO bookings (user_id, event_id, tickets, total_cents, booked_at) VALUES (?, ?, ?, ?, ?)')
        .run(user.id, event.id, tickets, event.price_cents * tickets, bookedAt);
      const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(lastInsertRowid) as unknown as BookingRow;
      return { status: 201, booking: toBooking(row) };
    });

    res.status(outcome.status).json(outcome.booking ?? { error: outcome.error });
  });

  return router;
}
