import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { event, mockApi, renderApp, user } from './helpers';

const booking = (patch: object = {}) => ({
  id: 7,
  tickets: 2,
  totalPrice: 500,
  bookedAt: '2026-01-01T00:00:00.000Z',
  status: 'confirmed',
  event: event(),
  ...patch,
});
const row = async (name: string) => (await screen.findByRole('heading', { name })).closest('li')!;

describe('My Bookings page', () => {
  it('offers Cancel only for confirmed bookings of events that have not started', async () => {
    mockApi({
      'GET /api/bookings/me': {
        body: [
          booking(),
          booking({ id: 8, status: 'cancelled', event: event({ name: 'Cancelled Show' }) }),
          booking({ id: 9, event: event({ name: 'Old Show', startsAt: '2000-01-01T00:00:00.000Z' }) }),
        ],
      },
    });
    renderApp('/bookings', user);
    expect(within(await row('Sample Show')).getByRole('button', { name: 'Cancel' })).toBeEnabled();
    expect(within(await row('Cancelled Show')).queryByRole('button')).not.toBeInTheDocument();
    expect(within(await row('Old Show')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('cancels after confirmation and shows the new status', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    let status = 'confirmed';
    mockApi({
      'GET /api/bookings/me': () => ({ body: [booking({ status })] }),
      'POST /api/bookings/7/cancel': () => {
        status = 'cancelled';
        return { body: booking({ status }) };
      },
    });
    const ui = renderApp('/bookings', user);
    await ui.click(within(await row('Sample Show')).getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Booking cancelled');
    expect(await screen.findByText('cancelled')).toBeInTheDocument();
  });

  it('does nothing if the confirmation is dismissed', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const calls = mockApi({ 'GET /api/bookings/me': { body: [booking()] } });
    const ui = renderApp('/bookings', user);
    await ui.click(within(await row('Sample Show')).getByRole('button', { name: 'Cancel' }));
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('shows the server error when cancelling fails', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mockApi({
      'GET /api/bookings/me': { body: [booking()] },
      'POST /api/bookings/7/cancel': { status: 409, body: { error: 'This booking is already cancelled' } },
    });
    const ui = renderApp('/bookings', user);
    await ui.click(within(await row('Sample Show')).getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already cancelled');
  });
});
