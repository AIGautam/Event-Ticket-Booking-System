import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Session } from './types';

export class ApiError extends Error {}

interface Notice {
  kind: 'success' | 'error';
  text: string;
}

interface AppState {
  session: Session | null;
  signIn: (session: Session) => void;
  signOut: () => void;
  api: <T>(path: string, options?: { method?: string; body?: unknown }) => Promise<T>;
  notify: (kind: Notice['kind'], text: string) => void;
  notice: Notice | null;
  clearNotice: () => void;
}

const Context = createContext<AppState | null>(null);

function storedSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem('session') ?? 'null');
  } catch {
    return null;
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(storedSession);
  const [notice, setNotice] = useState<Notice | null>(null);

  const signIn = useCallback((next: Session) => {
    localStorage.setItem('session', JSON.stringify(next));
    setNotice(null);
    setSession(next);
  }, []);
  const signOut = useCallback(() => {
    localStorage.removeItem('session');
    setNotice(null);
    setSession(null);
  }, []);
  const notify = useCallback((kind: Notice['kind'], text: string) => setNotice({ kind, text }), []);
  const clearNotice = useCallback(() => setNotice(null), []);

  const token = session?.token;
  const api = useCallback(
    async <T,>(path: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<T> => {
      const headers: Record<string, string> = {};
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (token) headers.Authorization = `Bearer ${token}`;
      let res: Response;
      try {
        res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      } catch {
        throw new ApiError('Cannot reach the server. Check that the backend is running.');
      }
      const data = res.status === 204 ? null : await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 401 && token) signOut();
        throw new ApiError(data?.error ?? `Request failed (${res.status})`);
      }
      return data as T;
    },
    [token, signOut],
  );

  const value = useMemo(
    () => ({ session, signIn, signOut, api, notify, notice, clearNotice }),
    [session, signIn, signOut, api, notify, notice, clearNotice],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useApp() {
  const state = useContext(Context);
  if (!state) throw new Error('useApp must be used inside AppProvider');
  return state;
}
