import { useCallback, useEffect, useState } from 'react';
import { useApp } from './context';

/** Loads a GET endpoint, and again whenever the path changes or reload() is called. */
export function useResource<T>(path: string) {
  const { api, notify } = useApp();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true; // ignore replies that arrive after a newer request
    setLoading(true);
    api<T>(path)
      .then((result) => current && setData(result))
      .catch((error: Error) => {
        if (!current) return;
        setData(null);
        notify('error', error.message);
      })
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [api, notify, path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, loading, reload };
}

/** The current time, refreshed regularly so that Book and Cancel disable when an event starts. */
export function useNow(intervalMs = 10_000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
