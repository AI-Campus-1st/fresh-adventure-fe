// Load the weekly briefing (GET /v1/briefing). Every error, 404 included, is shown as an error.
// 404 used to show the recorded example (briefingExample.ts) from before the API existed. be #47 now answers 404
// `result_not_found` when a mart is loaded wrong (the message names the table), so the example would hide a real
// problem behind made-up cards (be #47 한승 12/31). The example stays for tests and the `isExample` label.
import { useApi } from '../../hooks/useApi';
import type { BriefingBody } from '../../services/api/briefingTypes';

export type BriefingLoad =
  | { state: 'loading' }
  | { state: 'ok'; body: BriefingBody; source: 'api' | 'example' }
  | { state: 'error'; message: string };

export function useBriefing(): BriefingLoad {
  const r = useApi<BriefingBody>('/briefing');
  if (r.state === 'ok') return { state: 'ok', body: r.body, source: 'api' };
  if (r.state === 'error') return { state: 'error', message: r.message };
  return { state: 'loading' };
}
