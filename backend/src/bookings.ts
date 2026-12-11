import { Router } from 'express';
import { toBooking } from './bookingRepository.js';
import { transaction } from './db.js';
import { toEvent } from './eventRepository.js';
import type { AppDeps, BookingRow, EventRow, UserRow } from './types.js';

export function bookingRouter({ db, now }: AppDeps) {
  const router = Router();

  const findBooking = (id: unknown) =>
    db.prepare('SELECT * FROM bookings WHERE id = ?').get(Number(id) || 0) as BookingRow | undefined;
  // Deliberately includes deleted events so that booking history stays readable.
  const eventOf = (booking: BookingRow) =>
    db.prepare('SELECT * FROM events WHERE id = ?').get(booking.event_id) as unknown as EventRow;
  const withEvent = (booking: BookingRow) => ({ ...toBooking(booking), event: toEvent(eventOf(booking)) });

  router.get('/me', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM bookings WHERE user_id = ? ORDER BY booked_at DESC, id DESC')
      .all((res.locals.user as UserRow).id) as unknown as BookingRow[];
    res.json(rows.map(withEvent));
  });

  router.post('/:id/cancel', (req, res) => {
    const user = res.locals.user as UserRow;
    const outcome = transaction(db, () => {
      const booking = findBooking(req.params.id);
      if (!booking) return { status: 404, error: 'Booking not found' };
      if (booking.user_id !== user.id) return { status: 403, error: 'You can only cancel your own bookings' };
      if (booking.status === 'cancelled') return { status: 409, error: 'This booking is already cancelled' };
      if (eventOf(booking).starts_at <= now().toISOString()) {
        return { status: 409, error: 'The event has started, so this booking can no longer be cancelled' };
      }
      db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(booking.id);
      db.prepare('UPDATE events SET available_seats = available_seats + ? WHERE id = ?').run(
        booking.tickets,
        booking.event_id,
      );
      return { status: 200, booking: withEvent(findBooking(booking.id)!) };
    });

    res.status(outcome.status).json(outcome.booking ?? { error: outcome.error });
  });

  return router;
}
