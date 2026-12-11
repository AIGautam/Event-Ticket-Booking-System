import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { admin, event, mockApi, renderApp, user } from './helpers';

const row = async (name: string) => (await screen.findByRole('heading', { name })).closest('li')!;
const list = { 'GET /api/events/search': { body: [event()] } };

async function fillEventForm(ui: ReturnType<typeof renderApp>) {
  await ui.type(screen.getByLabelText('Event code'), 'NEW-1');
  await ui.type(screen.getByLabelText('Name'), 'New Show');
  await ui.type(screen.getByLabelText('Venue'), 'Hall B');
  await ui.type(screen.getByLabelText('Category'), 'Music');
  await ui.type(screen.getByLabelText('Date and time'), '2999-05-01T19:30');
  await ui.type(screen.getByLabelText('Ticket price'), '99.5');
}

describe('admin page', () => {
  it('is not available to normal users', async () => {
    mockApi(list);
    renderApp('/admin', user);
    expect(screen.getByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
  });

  it('creates an event', async () => {
    const calls = mockApi({ ...list, 'POST /api/events': { status: 201, body: event() } });
    const ui = renderApp('/admin', admin);
    await fillEventForm(ui);
    await ui.type(screen.getByLabelText('Available seats'), '80');
    await ui.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Event created');
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      eventCode: 'NEW-1',
      name: 'New Show',
      venue: 'Hall B',
      category: 'Music',
      startsAt: new Date('2999-05-01T19:30').toISOString(),
      price: 99.5,
      availableSeats: 80,
    });
  });

  it('keeps what was typed and explains a duplicate code', async () => {
    mockApi({ ...list, 'POST /api/events': { status: 409, body: { error: 'That event code is already in use' } } });
    const ui = renderApp('/admin', admin);
    await fillEventForm(ui);
    await ui.type(screen.getByLabelText('Available seats'), '80');
    await ui.click(screen.getByRole('button', { name: 'Create event' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already in use');
    expect(screen.getByLabelText('Event code')).toHaveValue('NEW-1');
  });

  it('edits an event without overwriting its seat count', async () => {
    const calls = mockApi({ ...list, 'PUT /api/events/1': { body: event() } });
    const ui = renderApp('/admin', admin);
    await ui.click(within(await row('Sample Show')).getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Event code')).toHaveValue('SHOW-1');
    expect(screen.queryByLabelText('Available seats')).not.toBeInTheDocument();
    await ui.clear(screen.getByLabelText('Name'));
    await ui.type(screen.getByLabelText('Name'), 'Renamed Show');
    await ui.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Event updated');
    const sent = calls.find((c) => c.method === 'PUT')!.body;
    expect(sent.name).toBe('Renamed Show');
    expect(sent.startsAt).toBe(event().startsAt);
    expect(sent).not.toHaveProperty('availableSeats');
  });

  it('adds seats', async () => {
    const calls = mockApi({ ...list, 'POST /api/events/1/add-seats': { body: event({ availableSeats: 55 }) } });
    const ui = renderApp('/admin', admin);
    const item = await row('Sample Show');
    await ui.type(within(item).getByLabelText('Seats to add'), '50');
    await ui.click(within(item).getByRole('button', { name: 'Add seats' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Added 50 seats');
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ seats: 50 });
  });

  it('deletes after confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const calls = mockApi({ ...list, 'DELETE /api/events/1': { status: 204 } });
    const ui = renderApp('/admin', admin);
    await ui.click(within(await row('Sample Show')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Event deleted');
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  });
});
