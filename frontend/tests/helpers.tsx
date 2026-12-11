import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { App } from '../src/App';

export interface Call {
  method: string;
  url: URL;
  body: any;
  auth: string | null;
}
type Reply = { status?: number; body?: unknown };
type Routes = Record<string, Reply | ((call: Call) => Reply)>;

/** Replaces fetch with a table of "METHOD /path" replies and records every request. */
export function mockApi(routes: Routes) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'http://localhost');
    const call: Call = {
      method: init.method ?? 'GET',
      url,
      body: init.body ? JSON.parse(init.body as string) : undefined,
      auth: new Headers(init.headers).get('authorization'),
    };
    calls.push(call);
    const route = routes[`${call.method} ${url.pathname}`];
    const reply = typeof route === 'function' ? route(call) : (route ?? { status: 404, body: { error: 'No mock' } });
    const status = reply.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(reply.body ?? {}), { status });
  });
  return calls;
}

export const user = { id: 2, name: 'Asha', email: 'asha@example.com', role: 'user' as const };
export const admin = { id: 1, name: 'Admin', email: 'admin@example.com', role: 'admin' as const };

export function event(patch: object = {}) {
  return {
    id: 1,
    eventCode: 'SHOW-1',
    name: 'Sample Show',
    venue: 'Main Hall',
    category: 'Theatre',
    startsAt: '2999-02-01T18:00:00.000Z',
    price: 250,
    availableSeats: 5,
    ...patch,
  };
}

export function renderApp(path = '/', signedInAs?: typeof user | typeof admin) {
  if (signedInAs) localStorage.setItem('session', JSON.stringify({ token: 'test-token', user: signedInAs }));
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  return userEvent.setup();
}
