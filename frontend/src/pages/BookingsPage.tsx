import { useState } from 'react';
import { useApp } from '../context';
import { formatDateTime, formatPrice, plural } from '../format';
import { useNow, useResource } from '../hooks';
import type { Booking } from '../types';

export function BookingsPage() {
  const { api, notify } = useApp();
  const { data: bookings, loading, reload } = useResource<Booking[]>('/bookings/me');
  const [busyId, setBusyId] = useState<number | null>(null);
  const now = useNow();

  async function cancel(booking: Booking) {
    if (!window.confirm(`Cancel your booking for ${booking.event.name}?`)) return;
    setBusyId(booking.id);
    try {
      await api(`/bookings/${booking.id}/cancel`, { method: 'POST' });
      notify('success', `Booking cancelled. ${plural(booking.tickets, 'seat')} released.`);
    } catch (error) {
      notify('error', (error as Error).message);
    } finally {
      setBusyId(null);
      reload();
    }
  }

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">My Bookings</h1>
      {!bookings && loading && <p>Loading bookings…</p>}
      {bookings?.length === 0 && <p className="card text-center text-stone-600">You have no bookings yet.</p>}
      <ul className="flex flex-col gap-3">
        {bookings?.map((booking) => {
          const started = new Date(booking.event.startsAt).getTime() <= now;
          const confirmed = booking.status === 'confirmed';
          return (
            <li key={booking.id} className="card flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold break-words">{booking.event.name}</h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      confirmed ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-700'
                    }`}
                  >
                    {booking.status}
                  </span>
                </div>
                <p className="text-sm text-stone-600">
                  {formatDateTime(booking.event.startsAt)} · {booking.event.venue}
                </p>
                <p className="text-sm">
                  {plural(booking.tickets, 'ticket')} · <strong>{formatPrice(booking.totalPrice)}</strong> · booked{' '}
                  {formatDateTime(booking.bookedAt)}
                </p>
              </div>
              {confirmed && !started && (
                <button type="button" className="btn-danger" disabled={busyId === booking.id} onClick={() => cancel(booking)}>
                  Cancel
                </button>
              )}
              {confirmed && started && <span className="text-sm text-stone-500">Event started</span>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
