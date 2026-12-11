import { type RequestHandler, Router } from 'express';
import { eventRepository, toEvent } from './eventRepository.js';
import { buildSearch } from './search.js';
import type { AppDeps, EventRow } from './types.js';
import { parseEvent } from './validation.js';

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
    db.prepare('UPDATE events SET deleted_at = ? WHERE id = ?').run(now().toISOString(), existing.id);
    res.status(204).end();
  });

  return router;
}
