import { useEffect, useState } from 'react';
import { apiGet } from '../services/api/client';

type Health = { state: 'loading' } | { state: 'ok'; detail: string } | { state: 'error'; detail: string };

// Skeleton screen: confirms that the app runs and that /v1 reaches the backend. Pages replace it (J08b).
export function App() {
  const [health, setHealth] = useState<Health>({ state: 'loading' });

  useEffect(() => {
    const ctrl = new AbortController();
    apiGet<unknown>('/health/db', { signal: ctrl.signal })
      .then((body) => setHealth({ state: 'ok', detail: JSON.stringify(body) }))
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setHealth({ state: 'error', detail: e instanceof Error ? e.message : String(e) });
      });
    return () => ctrl.abort();
  }, []);

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 24 }}>
      <h1>fresh-adventure</h1>
      <p>앱 골격 (fe #22). 화면은 J08b에서 채웁니다.</p>
      <p>
        API 연결 (<code>/v1/health/db</code>):{' '}
        {health.state === 'loading' ? '확인 중…' : health.state === 'ok' ? `정상 ${health.detail}` : `실패 — ${health.detail}`}
      </p>
    </main>
  );
}
