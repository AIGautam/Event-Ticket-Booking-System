import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { event, mockApi, renderApp, user } from './helpers';

const card = async (name: string) => (await screen.findByRole('heading', { name })).closest('article')!;

describe('events page', () => {
  it('books the chosen quantity, confirms it and reloads seats', async () => {
    let seats = 5;
    const calls = mockApi({
      'GET /api/events/search': () => ({ body: [event({ availableSeats: seats })] }),
      'POST /api/events/1/book': () => {
        seats = 3;
        return { status: 201, body: { totalPrice: 500 } };
      },
    });
    const ui = renderApp('/', user);
    const show = await card('Sample Show');
    const quantity = within(show).getByLabelText('Tickets');
    await ui.clear(quantity);
    await ui.type(quantity, '2');
    await ui.click(within(show).getByRole('button', { name: 'Book' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Booked 2 tickets for Sample Show');
    await waitFor(() => expect(show).toHaveTextContent('3 seats left'));
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ tickets: 2 });
  });

  it('shows the server error when booking fails', async () => {
    mockApi({
      'GET /api/events/search': { body: [event()] },
      'POST /api/events/1/book': { status: 409, body: { error: 'Only 1 seat(s) are available' } },
    });
    const ui = renderApp('/', user);
    await ui.click(within(await card('Sample Show')).getByRole('button', { name: 'Book' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only 1 seat(s) are available');
  });

  it.each(['0', '6', '1.5'])('does not send a quantity of %s', async (value) => {
    const calls = mockApi({ 'GET /api/events/search': { body: [event()] } });
    const ui = renderApp('/', user);
    const show = await card('Sample Show');
    await ui.clear(within(show).getByLabelText('Tickets'));
    await ui.type(within(show).getByLabelText('Tickets'), value);
    await ui.click(within(show).getByRole('button', { name: 'Book' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('whole number from 1 to 5');
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('disables booking for sold-out and started events', async () => {
    mockApi({
      'GET /api/events/search': {
        body: [
          event({ id: 1, name: 'Full House', availableSeats: 0 }),
          event({ id: 2, name: 'Old Show', startsAt: '2000-01-01T00:00:00.000Z' }),
        ],
      },
    });
    renderApp('/', user);
    expect(within(await card('Full House')).getByRole('button', { name: 'Sold out' })).toBeDisabled();
    expect(within(await card('Old Show')).getByRole('button', { name: 'Started' })).toBeDisabled();
  });

  it('sends the chosen filters to the search endpoint', async () => {
    const calls = mockApi({ 'GET /api/events/search': { body: [] } });
    const ui = renderApp('/', user);
    await ui.type(screen.getByLabelText('Name'), 'rock');
    await ui.type(screen.getByLabelText('Venue'), 'arena');
    await ui.type(screen.getByLabelText('Category'), 'Music');
    await ui.type(screen.getByLabelText('From date'), '2999-01-01');
    await ui.type(screen.getByLabelText('To date'), '2999-01-31');
    await ui.type(screen.getByLabelText('Min price'), '10');
    await ui.type(screen.getByLabelText('Max price'), '90');
    await ui.click(screen.getByRole('button', { name: 'Search' }));

    const query = Object.fromEntries(calls.at(-1)!.url.searchParams);
    expect(query).toEqual({
      name: 'rock',
      venue: 'arena',
      category: 'Music',
      // whole days in the visitor's own time zone
      from: new Date('2999-01-01T00:00:00.000').toISOString(),
      to: new Date('2999-01-31T23:59:59.999').toISOString(),
      minPrice: '10',
      maxPrice: '90',
    });
    expect(await screen.findByText('No events match your search.')).toBeInTheDocument();
  });
});
