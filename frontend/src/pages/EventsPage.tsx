import { useState, type FormEvent } from 'react';
import { EventCard } from '../components/EventCard';
import { useApp } from '../context';
import { useNow, useResource } from '../hooks';
import type { EventItem } from '../types';

const FILTERS = [
  { name: 'name', label: 'Name', type: 'text' },
  { name: 'venue', label: 'Venue', type: 'text' },
  { name: 'category', label: 'Category', type: 'text' },
  { name: 'from', label: 'From date', type: 'date' },
  { name: 'to', label: 'To date', type: 'date' },
  { name: 'minPrice', label: 'Min price', type: 'number' },
  { name: 'maxPrice', label: 'Max price', type: 'number' },
];

function toQuery(form: HTMLFormElement) {
  const params = new URLSearchParams();
  for (const [key, raw] of new FormData(form)) {
    const value = String(raw).trim();
    if (!value) continue;
    // Dates mean whole days where the visitor is, so send exact instants.
    if (key === 'from') params.set(key, new Date(`${value}T00:00:00.000`).toISOString());
    else if (key === 'to') params.set(key, new Date(`${value}T23:59:59.999`).toISOString());
    else params.set(key, value);
  }
  return params.toString();
}

export function EventsPage() {
  const { clearNotice } = useApp();
  const [query, setQuery] = useState('');
  const { data: events, loading, reload } = useResource<EventItem[]>(`/events/search${query ? `?${query}` : ''}`);
  const now = useNow();

  function search(submitted: FormEvent<HTMLFormElement>) {
    submitted.preventDefault();
    clearNotice();
    setQuery(toQuery(submitted.currentTarget));
    reload();
  }

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Upcoming events</h1>
      <form
        className="card mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={search}
        onReset={() => setQuery('')}
        aria-label="Search events"
      >
        {FILTERS.map((filter) => (
          <label className="field" key={filter.name}>
            {filter.label}
            <input
              className="input"
              name={filter.name}
              type={filter.type}
              min={filter.type === 'number' ? 0 : undefined}
              step={filter.type === 'number' ? '0.01' : undefined}
            />
          </label>
        ))}
        <label className="flex items-center gap-2 self-end py-2 text-sm">
          <input type="checkbox" name="includePast" value="true" className="size-4" />
          Show started events
        </label>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
          <button className="btn-primary">Search</button>
          <button type="reset" className="btn-secondary">
            Clear
          </button>
        </div>
      </form>

      {!events && loading && <p>Loading events…</p>}
      {events?.length === 0 && <p className="card text-center text-stone-600">No events match your search.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {events?.map((event) => <EventCard key={event.id} event={event} now={now} onChanged={reload} />)}
      </div>
    </>
  );
}
