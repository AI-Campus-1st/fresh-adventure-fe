// AI sourcing research (AI01) skeleton: the POST → poll flow with fake requests, and the answer screen states.
// The response shape is provisional until 김한승's shape in main #157; these tests pin the screen rules, not field names.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { AskZone } from '../../../src/features/briefing/AskZone';
import { AI_LABEL, NOT_ADVICE, OUTCOME_TEXT, ResearchView } from '../../../src/features/research/ResearchView';
import {
  RESEARCH_TIMEOUT,
  RESEARCH_UNAVAILABLE,
  runResearch,
  type ResearchDeps,
  type ResearchRun,
} from '../../../src/features/research/runResearch';
import { ApiError } from '../../../src/services/api/client';
import type { ResearchData, ResearchState } from '../../../src/services/api/researchTypes';

const meta = { as_of: '2026-12-07', sources: [], notes: [] };

const done = (over: Partial<ResearchData> = {}): ResearchData => ({
  research_id: 'r1',
  question: '봄에 들여올 과일',
  state: 'completed',
  outcome: 'matches',
  message: null,
  candidates: [
    { item_id: 'F01', item_name_ko: '딸기', summary: '도매 거래량이 작년보다 늘었어요.', citation_ids: ['c2', 'c1'] },
  ],
  citations: [
    { citation_id: 'c1', label: '시장 성장률 (BS01)', source: '도매시장 정산정보', period: '2025-11~2026-10', url: null },
    { citation_id: 'c2', label: '지속 관심 (MK01)', source: 'NAVER 데이터랩', period: '2026-08~10', url: null },
  ],
  limitations: ['관심 지수는 판매량이 아니에요.'],
  error: null,
  ...over,
});

/** Fake backend: POST answers `start`, each GET answers the next state in `states`, the last one with `final`. */
function fakeDeps(states: ResearchState[], final: ResearchData, opts: { postError?: unknown } = {}) {
  let t = 0;
  let calls = 0;
  const deps: ResearchDeps = {
    post: async () => {
      if (opts.postError) throw opts.postError;
      return { data: { research_id: 'r1', state: 'queued' }, meta };
    },
    get: async (path) => {
      expect(path).toBe('/research/r1');
      const s = states[Math.min(calls++, states.length - 1)]!;
      return { data: s === 'completed' || s === 'failed' ? { ...final, state: s } : { ...final, state: s, outcome: null }, meta };
    },
    sleep: async (ms) => {
      t += ms;
    },
    now: () => t,
  };
  return deps;
}

const opts = { intervalMs: 1000, timeoutMs: 5000 };

describe('runResearch: POST /v1/research, then poll GET /v1/research/{id}', () => {
  it('reports exploring states, then the completed answer', async () => {
    const seen: ResearchRun[] = [];
    const last = await runResearch('봄에 들여올 과일', (r) => seen.push(r), new AbortController().signal, fakeDeps(['queued', 'running', 'completed'], done()), opts);
    expect(seen.map((r) => (r.phase === 'exploring' ? `exploring:${r.state}` : r.phase))).toEqual([
      'exploring:null',
      'exploring:queued',
      'exploring:queued',
      'exploring:running',
      'done',
    ]);
    expect(last.phase === 'done' && last.data.candidates[0]!.item_id).toBe('F01');
  });

  it('ends on a failed research as an answer, not a thrown error', async () => {
    const last = await runResearch('q', () => {}, new AbortController().signal, fakeDeps(['failed'], done({ error: '도구 호출 실패' })), opts);
    expect(last.phase === 'done' && last.data.state).toBe('failed');
  });

  it('says the endpoint is not connected yet on 404, 405, or 501', async () => {
    for (const status of [404, 405, 501]) {
      const last = await runResearch('q', () => {}, new AbortController().signal, fakeDeps([], done(), { postError: new ApiError(status, null, 'x') }), opts);
      expect(last).toEqual({ phase: 'error', question: 'q', unavailable: true, message: RESEARCH_UNAVAILABLE });
    }
  });

  it('shows other errors as they come', async () => {
    const last = await runResearch('q', () => {}, new AbortController().signal, fakeDeps([], done(), { postError: new ApiError(503, 'budget', '예산 한도') }), opts);
    expect(last).toEqual({ phase: 'error', question: 'q', unavailable: false, message: '예산 한도' });
  });

  it('gives up after the timeout', async () => {
    const last = await runResearch('q', () => {}, new AbortController().signal, fakeDeps(['running'], done()), opts);
    expect(last).toEqual({ phase: 'error', question: 'q', unavailable: false, message: RESEARCH_TIMEOUT });
  });

  it('stops reporting once aborted (a newer question)', async () => {
    const c = new AbortController();
    const seen: ResearchRun[] = [];
    const deps = fakeDeps(['running', 'completed'], done());
    const get = deps.get;
    deps.get = async (p, i) => {
      c.abort();
      return get(p, i);
    };
    await runResearch('q', (r) => seen.push(r), c.signal, deps, opts).catch(() => {});
    expect(seen.some((r) => r.phase === 'done')).toBe(false);
  });
});

describe('ResearchView', () => {
  const html = (run: ResearchRun) => renderToStaticMarkup(<ResearchView run={run} />);

  it('draws nothing before a question', () => {
    expect(html({ phase: 'idle' })).toBe('');
  });

  it('shows the question and 탐험 중 steps while running, without the AI label', () => {
    const h = html({ phase: 'exploring', question: '봄 과일', state: 'running' });
    expect(h).toContain('봄 과일');
    expect(h).toContain('탐험 중');
    expect(h).toContain('aria-current="step"');
    expect(h).not.toContain(AI_LABEL);
  });

  it('labels the answer, links candidates to Product Intelligence, and numbers sources in table order', () => {
    const h = html({ phase: 'done', question: '봄 과일', data: done() });
    expect(h).toContain(AI_LABEL);
    expect(h).toContain('href="#/intel/F01"');
    expect(h).toContain('도매 거래량이 작년보다 늘었어요.');
    // c2 is the second row of the source table, c1 the first: the references follow the table numbers.
    expect(h.indexOf('[2]')).toBeLessThan(h.indexOf('[1]'));
    expect(h).toContain('근거 자료·출처');
    expect(h).toContain(NOT_ADVICE);
    expect(h).toMatch(/caution__badge">주의<\/span><span>관심 지수는 판매량이 아니에요\.<\/span>/);
  });

  it('shows the API message for no match or insufficient evidence, else the fallback copy', () => {
    expect(html({ phase: 'done', question: 'q', data: done({ outcome: 'insufficient_evidence', candidates: [], message: '가격 근거가 없어요.' }) })).toContain(
      '가격 근거가 없어요.',
    );
    const h = html({ phase: 'done', question: 'q', data: done({ outcome: 'no_match', candidates: [] }) });
    expect(h).toContain(OUTCOME_TEXT.no_match);
    expect(h).not.toContain('살펴볼 후보');
  });

  it('shows a failed research and the not-connected notice', () => {
    expect(html({ phase: 'done', question: 'q', data: done({ state: 'failed', error: '도구 호출 실패' }) })).toContain('탐험을 끝내지 못했어요. (도구 호출 실패)');
    const h = html({ phase: 'error', question: 'q', unavailable: true, message: RESEARCH_UNAVAILABLE });
    expect(h).toContain(RESEARCH_UNAVAILABLE);
    expect(h).not.toContain('role="alert"');
  });
});

describe('AskZone send', () => {
  it('keeps the button disabled with an empty box, and says the AI answer is unverified when sending is wired', () => {
    const wired = renderToStaticMarkup(<AskZone chipsLabel="x" questions={[]} onSend={() => {}} />);
    expect(wired).toContain('AI 응답은 검증 전이에요');
    expect(wired).toMatch(/class="send-btn" disabled=""/);
    const off = renderToStaticMarkup(<AskZone chipsLabel="x" questions={[]} />);
    expect(off).toContain('AI 소싱 질문은 연결 준비 중이에요.');
  });
});
