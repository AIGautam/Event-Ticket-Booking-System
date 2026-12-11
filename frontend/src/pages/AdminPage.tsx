import { useState, type FormEvent } from 'react';
import { EventForm } from '../components/EventForm';
import { useApp } from '../context';
import { formatDateTime, formatPrice, plural } from '../format';
import { useResource } from '../hooks';
import type { EventItem } from '../types';

export function AdminPage() {
  const { api, notify } = useApp();
  const { data: events, loading, reload } = useResource<EventItem[]>('/events/search?includePast=true');
  const [editing, setEditing] = useState<EventItem | null>(null);

  /** Runs one admin action, reports the outcome and refreshes the list. */
  async function run(action: () => Promise<unknown>, success: string) {
    try {
      await action();
      notify('success', success);
      return true;
    } catch (error) {
      notify('error', (error as Error).message);
      return false;
    } finally {
      reload();
    }
  }

  async function addSeats(event: EventItem, submitted: FormEvent<HTMLFormElement>) {
    submitted.preventDefault();
    const form = submitted.currentTarget;
    const seats = Number(new FormData(form).get('seats'));
    if (!Number.isInteger(seats) || seats < 1) return notify('error', 'Enter a whole number of seats, 1 or more.');
    const added = await run(
      () => api(`/events/${event.id}/add-seats`, { method: 'POST', body: { seats } }),
      `Added ${plural(seats, 'seat')} to ${event.name}.`,
    );
    if (added) form.reset();
  }

  async function remove(event: EventItem) {
    if (!window.confirm(`Delete ${event.name}? This cannot be undone.`)) return;
    const removed = await run(() => api(`/events/${event.id}`, { method: 'DELETE' }), 'Event deleted.');
    if (removed && editing?.id === event.id) setEditing(null);
  }

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Manage events</h1>
      <EventForm
        key={editing?.id ?? 'new'}
        editing={editing}
        onSaved={() => {
          setEditing(null);
          reload();
        }}
        onCancel={() => setEditing(null)}
      />
      {!events && loading && <p>Loading events…</p>}
      {events?.length === 0 && <p className="card text-center text-stone-600">No events yet.</p>}
      <ul className="flex flex-col gap-3">
        {events?.map((event) => (
          <li key={event.id} className="card flex flex-col gap-3 md:flex-row md:items-center">
            <div className="min-w-0 flex-1">
              <h2 className="font-bold break-words">{event.name}</h2>
              <p className="text-sm text-stone-600">
                <span className="font-mono">{event.eventCode}</span> · {formatDateTime(event.startsAt)} · {event.venue}
              </p>
              <p className="text-sm">
                {formatPrice(event.price)} · {plural(event.availableSeats, 'seat')} available
              </p>
            </div>
            <form className="flex items-end gap-2" onSubmit={(e) => addSeats(event, e)} noValidate>
              <label className="field w-28">
                Seats to add
                <input className="input" name="seats" type="number" min={1} step={1} />
              </label>
              <button className="btn-secondary h-10.5">Add seats</button>
            </form>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setEditing(event);
                  window.scrollTo?.({ top: 0, behavior: 'smooth' });
                }}
              >
                Edit
              </button>
              <button type="button" className="btn-danger" onClick={() => remove(event)}>
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
