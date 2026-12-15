// Load the weekly briefing. Until the backend serves GET /v1/briefing (404 today), show the recorded example
// (briefingExample.ts) and say so on screen. Any other error is shown as an error, not hidden behind the example.
import { useApi } from '../../hooks/useApi';
import type { BriefingBody } from '../../services/api/briefingTypes';
import { BRIEFING_EXAMPLE } from './briefingExample';

export type BriefingLoad =
  | { state: 'loading' }
  | { state: 'ok'; body: BriefingBody; source: 'api' | 'example' }
  | { state: 'error'; message: string };

export function useBriefing(): BriefingLoad {
  const r = useApi<BriefingBody>('/briefing');
  if (r.state === 'ok') return { state: 'ok', body: r.body, source: 'api' };
  if (r.state === 'error') {
    return r.status === 404 ? { state: 'ok', body: BRIEFING_EXAMPLE, source: 'example' } : { state: 'error', message: r.message };
  }
  return { state: 'loading' };
}
