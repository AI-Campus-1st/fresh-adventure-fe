// One AI sourcing research run (AI01, API_SPEC §3–§4): POST /v1/research, then poll GET /v1/research/{id} until it is
// completed or failed. Kept free of React so the flow is testable with fake requests (tests/unit/research).
import { ApiError, apiGet, apiPost } from '../../services/api/client';
import type { ResearchData, ResearchStartResponse, ResearchResponse, ResearchState } from '../../services/api/researchTypes';

export type ResearchRun =
  | { phase: 'idle' }
  | { phase: 'exploring'; question: string; state: ResearchState | null }
  | { phase: 'done'; question: string; data: ResearchData }
  | { phase: 'error'; question: string; message: string; unavailable: boolean };

export interface ResearchDeps {
  post: (path: string, body: unknown, init?: RequestInit) => Promise<unknown>;
  get: (path: string, init?: RequestInit) => Promise<unknown>;
  sleep: (ms: number, signal: AbortSignal) => Promise<void>;
  now: () => number;
}

export interface ResearchOptions {
  /** Wait between polls. */
  intervalMs: number;
  /** Give up after this long and say so; the backend keeps the record (GET /v1/reports). */
  timeoutMs: number;
}

/** Shown when the backend has no research endpoint yet (404/405/501): the screen falls back to the prototype. */
export const RESEARCH_UNAVAILABLE = 'AI 소싱 질문은 아직 연결 준비 중이에요.';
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

const isUnavailable = (e: unknown) => e instanceof ApiError && [404, 405, 501].includes(e.status);

/**
 * Run one research for `question`, reporting each step through `onUpdate`. Resolves with the last state, or
 * rejects only when `signal` is aborted (a new question or leaving the screen).
 */
export async function runResearch(
  question: string,
  onUpdate: (run: ResearchRun) => void,
  signal: AbortSignal,
  deps: ResearchDeps = defaultDeps,
  options: ResearchOptions = DEFAULT_OPTIONS,
): Promise<ResearchRun> {
  const report = (run: ResearchRun) => {
    if (!signal.aborted) onUpdate(run);
    return run;
  };
  const fail = (e: unknown) => {
    if (signal.aborted) throw signal.reason;
    return report({
      phase: 'error',
      question,
      unavailable: isUnavailable(e),
      message: isUnavailable(e) ? RESEARCH_UNAVAILABLE : e instanceof Error ? e.message : String(e),
    });
  };

  report({ phase: 'exploring', question, state: null });
  let id: string;
  try {
    const started = (await deps.post('/research', { question }, { signal })) as ResearchStartResponse;
    id = started.data.research_id;
    report({ phase: 'exploring', question, state: started.data.state });
  } catch (e) {
    return fail(e);
  }

  const start = deps.now();
  for (;;) {
    try {
      await deps.sleep(options.intervalMs, signal);
      const body = (await deps.get(`/research/${encodeURIComponent(id)}`, { signal })) as ResearchResponse;
      const d = body.data;
      if (d.state === 'completed' || d.state === 'failed') return report({ phase: 'done', question, data: d });
      report({ phase: 'exploring', question, state: d.state });
    } catch (e) {
      return fail(e);
    }
    if (deps.now() - start > options.timeoutMs) return report({ phase: 'error', question, unavailable: false, message: RESEARCH_TIMEOUT });
  }
}
