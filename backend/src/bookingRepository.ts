import type { BookingRow } from './types.js';

export const toBooking = (row: BookingRow) => ({
  id: row.id,
  userId: row.user_id,
  eventId: row.event_id,
  tickets: row.tickets,
  totalPrice: row.total_cents / 100,
  bookedAt: row.booked_at,
  status: row.status,
});
