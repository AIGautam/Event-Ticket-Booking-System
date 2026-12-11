import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context';
import type { Session } from '../types';

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { api, signIn, notify, clearNotice } = useApp();
  const [busy, setBusy] = useState(false);
  const registering = mode === 'register';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearNotice();
    setBusy(true);
    const body = Object.fromEntries(new FormData(event.currentTarget));
    try {
      signIn(await api<Session>(`/auth/${mode}`, { method: 'POST', body }));
      notify('success', registering ? 'Account created. Welcome!' : 'You are logged in.');
    } catch (error) {
      notify('error', (error as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="card mx-auto mt-8 max-w-sm">
      <h1 className="mb-4 text-2xl font-bold">{registering ? 'Create your account' : 'Log in'}</h1>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        {registering && (
          <label className="field">
            Name
            <input className="input" name="name" required maxLength={100} autoComplete="name" />
          </label>
        )}
        <label className="field">
          Email
          <input className="input" name="email" type="email" required autoComplete="email" />
        </label>
        <label className="field">
          Password
          <input
            className="input"
            name="password"
            type="password"
            required
            minLength={registering ? 8 : undefined}
            autoComplete={registering ? 'new-password' : 'current-password'}
          />
        </label>
        <button className="btn-primary mt-2" disabled={busy}>
          {registering ? 'Create account' : 'Log in'}
        </button>
      </form>
      <p className="mt-4 text-sm text-stone-600">
        {registering ? 'Already registered? ' : 'New here? '}
        <Link className="font-semibold text-indigo-700 underline" to={registering ? '/login' : '/register'} onClick={clearNotice}>
          {registering ? 'Go to log in' : 'Register'}
        </Link>
      </p>
    </div>
  );
}
