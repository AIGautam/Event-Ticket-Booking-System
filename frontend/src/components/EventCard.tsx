import { useState, type FormEvent } from 'react';
import { useApp } from '../context';
import { formatDateTime, formatPrice, plural } from '../format';
import type { EventItem } from '../types';

interface Props {
  event: EventItem;
  now: number;
  onChanged: () => void;
}

export function EventCard({ event, now, onChanged }: Props) {
  const { api, notify } = useApp();
  const [quantity, setQuantity] = useState('1');
  const [busy, setBusy] = useState(false);
  const started = new Date(event.startsAt).getTime() <= now;
  const soldOut = event.availableSeats === 0;
  const unavailable = started || soldOut;

  async function book(submitted: FormEvent) {
    submitted.preventDefault();
    const tickets = Number(quantity);
    if (!Number.isInteger(tickets) || tickets < 1 || tickets > event.availableSeats) {
      return notify('error', `Enter a whole number from 1 to ${event.availableSeats}.`);
    }
    setBusy(true);
    try {
      const booking = await api<{ totalPrice: number }>(`/events/${event.id}/book`, { method: 'POST', body: { tickets } });
      notify('success', `Booked ${plural(tickets, 'ticket')} for ${event.name} — ${formatPrice(booking.totalPrice)}.`);
      setQuantity('1');
    } catch (error) {
      notify('error', (error as Error).message);
    } finally {
      setBusy(false);
      onChanged(); // the seat count may have changed even when booking failed
    }
  }

  return (
    <article className="card flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">{event.category}</span>
        <span className="font-mono text-xs text-stone-500">{event.eventCode}</span>
      </div>
      <h2 className="text-lg font-bold break-words">{event.name}</h2>
      <p className="text-sm text-stone-600">
        {formatDateTime(event.startsAt)}
        <br />
        {event.venue}
      </p>
      <p className="flex items-baseline justify-between">
        <span className="text-xl font-bold">{formatPrice(event.price)}</span>
        <span className={`text-sm font-medium ${soldOut ? 'text-red-700' : 'text-emerald-700'}`}>
          {soldOut ? 'No seats left' : `${plural(event.availableSeats, 'seat')} left`}
        </span>
      </p>
      <form className="mt-auto flex items-end gap-2" onSubmit={book} noValidate>
        <label className="field w-24">
          Tickets
          <input
            className="input"
            type="number"
            inputMode="numeric"
            min={1}
            max={event.availableSeats}
            step={1}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            disabled={unavailable}
          />
        </label>
        <button className="btn-primary h-10.5 flex-1" disabled={unavailable || busy}>
          {started ? 'Started' : soldOut ? 'Sold out' : 'Book'}
        </button>
      </form>
    </article>
  );
}
