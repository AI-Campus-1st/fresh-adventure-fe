// One AI sourcing research run (AI01, be #27): POST /v1/research, then poll GET /v1/research/{id} every 1.5 s until it
// is completed or failed. Kept free of React so the flow is testable with fake requests (tests/unit/research).
import { ApiError, apiGet, apiPost } from '../../services/api/client';
import type {
  ResearchData,
  ResearchRequest,
  ResearchResponse,
  ResearchStartResponse,
  ResearchState,
  TraceStep,
} from '../../services/api/researchTypes';

/** `label` is what the screen repeats back: the question, or the item name for AI 해석. */
export type ResearchRun =
  | { phase: 'idle' }
  | { phase: 'exploring'; label: string; state: ResearchState | null; trace: TraceStep[] }
  | { phase: 'done'; label: string; data: ResearchData }
  | { phase: 'error'; label: string; message: string; unavailable: boolean };

export interface ResearchDeps {
  post: (path: string, body: unknown, init?: RequestInit) => Promise<unknown>;
  get: (path: string, init?: RequestInit) => Promise<unknown>;
  sleep: (ms: number, signal: AbortSignal) => Promise<void>;
  now: () => number;
}

export interface ResearchOptions {
  /** Wait between polls (be #27: poll every 1–2 s). */
  intervalMs: number;
  /** Give up after this long and say so. */
  timeoutMs: number;
}

/** Shown when the backend has no research endpoint (404/405/501). */
export const RESEARCH_UNAVAILABLE = 'AI 소싱 질문은 아직 연결 준비 중이에요.';
/** A memo revision whose earlier run the backend no longer has (memory store, lost on restart: main #157). */
export const PARENT_MISSING = '이전 결과를 찾을 수 없어요. 다시 질문해 주세요.';
export const RESEARCH_TIMEOUT = '탐험이 오래 걸리고 있어요. 잠시 뒤 다시 시도해 주세요.';

const DEFAULT_OPTIONS: ResearchOptions = { intervalMs: 1500, timeoutMs: 180_000 };

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(t);
      reject(signal.reason);
    });
  });

export const defaultDeps: ResearchDeps = { post: apiPost, get: apiGet, sleep, now: () => Date.now() };

// POST /v1/research returns 404/405 only when the route does not exist (GET of an unknown id is research_not_found).
const isUnavailable = (e: unknown) => e instanceof ApiError && [404, 405, 501].includes(e.status);

/**
 * Run one research, reporting each step through `onUpdate`. Resolves with the last state, or rejects only when
 * `signal` is aborted (a new request, another item, or leaving the screen).
 */
export async function runResearch(
  request: ResearchRequest,
  label: string,
  onUpdate: (run: ResearchRun) => void,
  signal: AbortSignal,
  deps: ResearchDeps = defaultDeps,
  options: ResearchOptions = DEFAULT_OPTIONS,
): Promise<ResearchRun> {
  const report = (run: ResearchRun) => {
    if (!signal.aborted) onUpdate(run);
    return run;
  };
  const fail = (e: unknown, first: boolean) => {
    if (signal.aborted) throw signal.reason;
    if (first && 'parent_research_id' in request && request.parent_research_id && e instanceof ApiError && e.code === 'research_not_found') {
      return report({ phase: 'error', label, unavailable: false, message: PARENT_MISSING });
    }
    const unavailable = first && isUnavailable(e);
    return report({
      phase: 'error',
      label,
      unavailable,
      message: unavailable ? RESEARCH_UNAVAILABLE : e instanceof Error ? e.message : String(e),
    });
  };

  report({ phase: 'exploring', label, state: null, trace: [] });
  let id: string;
  try {
    const started = (await deps.post('/research', request, { signal })) as ResearchStartResponse;
    id = started.data.research_id;
    report({ phase: 'exploring', label, state: started.data.state, trace: [] });
  } catch (e) {
    return fail(e, true);
  }

  const start = deps.now();
  for (;;) {
    try {
      await deps.sleep(options.intervalMs, signal);
      const d = ((await deps.get(`/research/${encodeURIComponent(id)}`, { signal })) as ResearchResponse).data;
      if (d.state === 'completed' || d.state === 'failed') return report({ phase: 'done', label, data: d });
      report({ phase: 'exploring', label, state: d.state, trace: d.trace });
    } catch (e) {
      return fail(e, false);
    }
    if (deps.now() - start > options.timeoutMs) return report({ phase: 'error', label, unavailable: false, message: RESEARCH_TIMEOUT });
  }
}
