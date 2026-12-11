import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { admin, mockApi, renderApp, user } from './helpers';

describe('authentication screens', () => {
  it('sends signed-out visitors to the login form', () => {
    mockApi({});
    renderApp('/');
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('logs in and shows the events page', async () => {
    const calls = mockApi({
      'POST /api/auth/login': { body: { token: 't1', user } },
      'GET /api/events/search': { body: [] },
    });
    const ui = renderApp('/login');
    await ui.type(screen.getByLabelText('Email'), user.email);
    await ui.type(screen.getByLabelText('Password'), 'password123');
    await ui.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(calls[0].body).toEqual({ email: user.email, password: 'password123' });
    expect(calls.at(-1)!.auth).toBe('Bearer t1');
  });

  it('shows the server message when login fails', async () => {
    mockApi({ 'POST /api/auth/login': { status: 401, body: { error: 'Invalid email or password' } } });
    const ui = renderApp('/login');
    await ui.type(screen.getByLabelText('Email'), 'x@example.com');
    await ui.type(screen.getByLabelText('Password'), 'wrongpass');
    await ui.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('registers a new account', async () => {
    const calls = mockApi({
      'POST /api/auth/register': { status: 201, body: { token: 't2', user } },
      'GET /api/events/search': { body: [] },
    });
    const ui = renderApp('/register');
    await ui.type(screen.getByLabelText('Name'), 'Asha');
    await ui.type(screen.getByLabelText('Email'), user.email);
    await ui.type(screen.getByLabelText('Password'), 'password123');
    await ui.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(calls[0].body.name).toBe('Asha');
  });

  it('shows the Admin link only to admins', () => {
    mockApi({ 'GET /api/events/search': { body: [] } });
    renderApp('/', user);
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('shows the Admin link to an admin and lets them log out', async () => {
    mockApi({ 'GET /api/events/search': { body: [] } });
    const ui = renderApp('/', admin);
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    await ui.click(screen.getByRole('button', { name: 'Log out' }));
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('returns to login when the server rejects the token', async () => {
    mockApi({ 'GET /api/events/search': { status: 401, body: { error: 'Please log in to continue' } } });
    renderApp('/', user);
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });
});
