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

/**
 * Load several GET /v1 resources at once (one per item, e.g. `/items/{id}/evidence` for every item in a report).
 * Results come back keyed by path; a new list cancels the requests of the old one. Paths are joined into one key, so
 * pass the same paths in the same order to keep the requests.
 */
export function useApiMany<T>(paths: readonly string[]): ReadonlyMap<string, Loaded<T>> {
  const key = paths.join('\n');
  const [result, setResult] = useState<ReadonlyMap<string, Loaded<T>>>(() => new Map(paths.map((p) => [p, { state: 'loading' }])));

  useEffect(() => {
    const list = key ? key.split('\n') : [];
    const ctrl = new AbortController();
    setResult(new Map(list.map((p) => [p, { state: 'loading' }])));
    for (const p of list) {
      apiGet<T>(p, { signal: ctrl.signal })
        .then((body) => {
          if (!ctrl.signal.aborted) setResult((m) => new Map(m).set(p, { state: 'ok', body }));
        })
        .catch((e: unknown) => {
          if (ctrl.signal.aborted) return;
          const r: Loaded<T> = {
            state: 'error',
            status: e instanceof ApiError ? e.status : null,
            message: e instanceof Error ? e.message : String(e),
          };
          setResult((m) => new Map(m).set(p, r));
        });
    }
    return () => ctrl.abort();
  }, [key]);

  return result;
}
