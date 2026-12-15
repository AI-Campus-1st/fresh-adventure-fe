// Load one GET /v1 resource for a screen. A new path cancels the previous request; null means "nothing to load yet".
import { useEffect, useState } from 'react';
import { ApiError, apiGet } from '../services/api/client';

export type Loaded<T> =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'ok'; body: T }
  | { state: 'error'; status: number | null; message: string };

export function useApi<T>(path: string | null): Loaded<T> {
  const [result, setResult] = useState<Loaded<T>>(path ? { state: 'loading' } : { state: 'idle' });

  useEffect(() => {
    if (!path) {
      setResult({ state: 'idle' });
      return;
    }
    const ctrl = new AbortController();
    setResult({ state: 'loading' });
    apiGet<T>(path, { signal: ctrl.signal })
      .then((body) => setResult({ state: 'ok', body }))
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setResult({
          state: 'error',
          status: e instanceof ApiError ? e.status : null,
          message: e instanceof Error ? e.message : String(e),
        });
      });
    return () => ctrl.abort();
  }, [path]);

  return result;
}
