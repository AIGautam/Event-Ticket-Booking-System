import { useState, type FormEvent } from 'react';
import { useApp } from '../context';
import type { EventItem } from '../types';

/** Formats an instant for <input type="datetime-local">, in the visitor's time zone. */
function toLocalInput(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

interface Props {
  editing: EventItem | null;
  onSaved: () => void;
  onCancel: () => void;
}

export function EventForm({ editing, onSaved, onCancel }: Props) {
  const { api, notify } = useApp();
  const [busy, setBusy] = useState(false);

  async function submit(submitted: FormEvent<HTMLFormElement>) {
    submitted.preventDefault();
    const form = submitted.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const unchangedTime = editing && values.startsAt === toLocalInput(editing.startsAt);
    const body = {
      eventCode: values.eventCode,
      name: values.name,
      venue: values.venue,
      category: values.category,
      startsAt: unchangedTime ? editing.startsAt : values.startsAt && new Date(values.startsAt).toISOString(),
      price: values.price === '' ? null : Number(values.price),
      // Seats of an existing event change only through bookings and "Add seats".
      ...(editing ? {} : { availableSeats: values.availableSeats === '' ? null : Number(values.availableSeats) }),
    };
    setBusy(true);
    try {
      await api(editing ? `/events/${editing.id}` : '/events', { method: editing ? 'PUT' : 'POST', body });
      notify('success', editing ? 'Event updated.' : 'Event created.');
      form.reset();
      onSaved();
    } catch (error) {
      notify('error', (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card mb-8 grid gap-3 sm:grid-cols-2" onSubmit={submit} aria-label="Event details">
      <h2 className="text-lg font-bold sm:col-span-2">{editing ? `Edit ${editing.eventCode}` : 'New event'}</h2>
      <label className="field">
        Event code
        <input className="input" name="eventCode" required maxLength={200} defaultValue={editing?.eventCode} />
      </label>
      <label className="field">
        Name
        <input className="input" name="name" required maxLength={200} defaultValue={editing?.name} />
      </label>
      <label className="field">
        Venue
        <input className="input" name="venue" required maxLength={200} defaultValue={editing?.venue} />
      </label>
      <label className="field">
        Category
        <input className="input" name="category" required maxLength={200} defaultValue={editing?.category} />
      </label>
      <label className="field">
        Date and time
        <input
          className="input"
          name="startsAt"
          type="datetime-local"
          required
          defaultValue={editing ? toLocalInput(editing.startsAt) : undefined}
        />
      </label>
      <label className="field">
        Ticket price
        <input className="input" name="price" type="number" min={0} step="0.01" required defaultValue={editing?.price} />
      </label>
      {!editing && (
        <label className="field">
          Available seats
          <input className="input" name="availableSeats" type="number" min={0} step={1} required />
        </label>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn-primary" disabled={busy}>
          {editing ? 'Save changes' : 'Create event'}
        </button>
        {editing && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Stop editing
          </button>
        )}
      </div>
    </form>
  );
}
