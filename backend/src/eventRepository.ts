import type { DatabaseSync } from 'node:sqlite';
import type { EventRow } from './types.js';

export const toEvent = (row: EventRow) => ({
  id: row.id,
  eventCode: row.event_code,
  name: row.name,
  venue: row.venue,
  category: row.category,
  startsAt: row.starts_at,
  price: row.price_cents / 100,
  availableSeats: row.available_seats,
});

export function eventRepository(db: DatabaseSync) {
  const findEvent = (id: unknown) =>
    db.prepare('SELECT * FROM events WHERE id = ? AND deleted_at IS NULL').get(Number(id) || 0) as EventRow | undefined;
  const codeTaken = (code: string, exceptId = 0) =>
    db.prepare('SELECT 1 FROM events WHERE event_code = ? AND id <> ? AND deleted_at IS NULL').get(code, exceptId) !==
    undefined;

  return { findEvent, codeTaken };
}
