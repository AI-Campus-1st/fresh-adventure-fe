// AI sourcing research (AI01, be #27): the POST → poll flow with fake requests, the answer screen, and the
// 상품 인텔리전스 AI 해석 panels. Response shape: be #27 app/schemas/research.py.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { AskZone } from '../../../src/features/briefing/AskZone';
import { AiInterpretation, InterpretationBody, PANELS } from '../../../src/features/research/AiInterpretation';
import { digTarget } from '../../../src/components/common/DigLoader';
import {
  AI_LABEL,
  docFields,
  ERROR_TEXT,
  EvidenceTable,
  evidenceName,
  NO_CANDIDATES,
  NOT_ADVICE,
  NOT_VALIDATED,
  ResearchView,
  traceAt,
} from '../../../src/features/research/ResearchView';
import type { Turn } from '../../../src/features/research/useResearch';
import {
  PARENT_MISSING,
  RESEARCH_TIMEOUT,
  RESEARCH_UNAVAILABLE,
  runResearch,
  type ResearchDeps,
  type ResearchRun,
} from '../../../src/features/research/runResearch';
import { ApiError } from '../../../src/services/api/client';
import type { EvidenceEntry, ResearchData, ResearchRequest, ResearchResult, ResearchState } from '../../../src/services/api/researchTypes';

const meta = { as_of: '2026-12-07', sources: [], notes: [] };

const ev = (id: string, api: string, name: string | null): EvidenceEntry => ({
  evidence_id: id,
  source_api: api,
  item_id: name ? 'F01' : null,
  fields: name ? { item_name_ko: name } : {},
  period: { from: '2025-11', to: '2026-10' },
  source: '도매시장 정산정보',
  fetched_at: '2026-12-07',
});

const result = (over: Partial<ResearchResult> = {}): ResearchResult => ({
  outcome: 'answered',
  answer: '딸기는 도매 거래량이 작년보다 늘었어요.',
  candidates: [{ item_id: 'F01', item_name_ko: '딸기', summary: '거래 성장 +5.0%', evidence_ids: ['E2', 'E1'] }],
  evidence: [ev('E1', '/v1/items/F01/market', '딸기'), ev('E2', '/v1/items/F01/interest', '딸기')],
  limitations: ['관심 지수는 판매량이 아니에요.', '문서 검색은 아직 지원하지 않아요'],
  validated: true,
  fallback_reason: null,
  interpretation: null,
  ...over,
});

const data = (over: Partial<ResearchData> = {}): ResearchData => ({
  research_id: 'r1',
  mode: 'question',
  question: '봄에 들여올 과일',
  item_ids: [],
  state: 'completed',
  created_at: '2026-12-16T07:00:00Z',
  updated_at: '2026-12-16T07:00:10Z',
  trace: [],
  result: result(),
  error: null,
  ...over,
});

const Q: ResearchRequest = { mode: 'question', question: '봄에 들여올 과일' };

/** Fake backend: POST answers `queued`, each GET answers the next state in `states`, the last one with `final`. */
function fakeDeps(states: ResearchState[], final: ResearchData, opts: { postError?: unknown } = {}) {
  let t = 0;
  let calls = 0;
  const posted: unknown[] = [];
  const deps: ResearchDeps = {
    post: async (path, body) => {
      expect(path).toBe('/research');
      posted.push(body);
      if (opts.postError) throw opts.postError;
      return { data: { research_id: 'r1', state: 'queued' }, meta };
    },
    get: async (path) => {
      expect(path).toBe('/research/r1');
      const s = states[Math.min(calls++, states.length - 1)]!;
      const running = s === 'queued' || s === 'running';
      return {
        data: running ? { ...final, state: s, result: null, trace: [{ step: 1, kind: 'tool', tool: 'get_market', item_ids: [], status: 'ok', duration_ms: 5 }] } : { ...final, state: s },
        meta,
      };
    },
    sleep: async (ms) => {
      t += ms;
    },
    now: () => t,
  };
  return { deps, posted };
}

const opts = { intervalMs: 1000, timeoutMs: 5000 };
const sig = () => new AbortController().signal;

describe('runResearch: POST /v1/research, then poll GET /v1/research/{id}', () => {
  it('posts the request as is, reports exploring states with the trace, then the completed answer', async () => {
    const seen: ResearchRun[] = [];
    const { deps, posted } = fakeDeps(['queued', 'running', 'completed'], data());
    const last = await runResearch(Q, '봄에 들여올 과일', (r) => seen.push(r), sig(), deps, opts);
    expect(posted).toEqual([Q]);
    expect(seen.map((r) => (r.phase === 'exploring' ? `exploring:${r.state}:${r.trace.length}` : r.phase))).toEqual([
      'exploring:null:0',
      'exploring:queued:0',
      'exploring:queued:1',
      'exploring:running:1',
      'done',
    ]);
    expect(last.phase === 'done' && last.data.result?.candidates[0]!.item_id).toBe('F01');
  });

  it('ends on a failed research as an answer, not a thrown error', async () => {
    const { deps } = fakeDeps(['failed'], data({ result: null, error: { code: 'llm_timeout', message: 'x' } }));
    const last = await runResearch(Q, 'q', () => {}, sig(), deps, opts);
    expect(last.phase === 'done' && last.data.state).toBe('failed');
  });

  it('says the endpoint is not connected yet when POST is 404, 405, or 501', async () => {
    for (const status of [404, 405, 501]) {
      const { deps } = fakeDeps([], data(), { postError: new ApiError(status, null, 'x') });
      expect(await runResearch(Q, 'q', () => {}, sig(), deps, opts)).toEqual({ phase: 'error', label: 'q', unavailable: true, message: RESEARCH_UNAVAILABLE });
    }
  });

  it('shows other errors as they come (for example a 422 on the question)', async () => {
    const { deps } = fakeDeps([], data(), { postError: new ApiError(422, 'validation_error', '질문은 500자까지예요') });
    expect(await runResearch(Q, 'q', () => {}, sig(), deps, opts)).toEqual({ phase: 'error', label: 'q', unavailable: false, message: '질문은 500자까지예요' });
  });

  it('says the earlier answer is gone when a memo revision gets research_not_found (backend restarted)', async () => {
    const { deps } = fakeDeps([], data(), { postError: new ApiError(404, 'research_not_found', 'x') });
    const revision: ResearchRequest = { mode: 'question', question: 'q', parent_research_id: 'r0', notes: ['수입산 빼고'] };
    expect(await runResearch(revision, 'q', () => {}, sig(), deps, opts)).toEqual({ phase: 'error', label: 'q', unavailable: false, message: PARENT_MISSING });
  });

  it('gives up after the timeout', async () => {
    const { deps } = fakeDeps(['running'], data());
    expect(await runResearch(Q, 'q', () => {}, sig(), deps, opts)).toEqual({ phase: 'error', label: 'q', unavailable: false, message: RESEARCH_TIMEOUT });
  });

  it('stops reporting once aborted (a newer request or another item)', async () => {
    const c = new AbortController();
    const seen: ResearchRun[] = [];
    const { deps } = fakeDeps(['running', 'completed'], data());
    const get = deps.get;
    deps.get = async (p, i) => {
      c.abort();
      return get(p, i);
    };
    await runResearch(Q, 'q', (r) => seen.push(r), c.signal, deps, opts).catch(() => {});
    expect(seen.some((r) => r.phase === 'done')).toBe(false);
  });
});

describe('ResearchView (question mode)', () => {
  const turn = (run: ResearchRun, notes: string[] = [], key = 1): Turn => ({ key, question: '봄 과일', notes, run });
  const view = (turns: Turn[]) => renderToStaticMarkup(<ResearchView turns={turns} onRevise={() => {}} busy={false} />);
  const html = (run: ResearchRun) => view([turn(run)]);
  const step = (kind: 'understand' | 'tool' | 'compose' | 'validate') => ({ step: 1, kind, tool: null, item_ids: [], status: 'ok' as const, duration_ms: 1 });

  it('draws nothing before a question', () => {
    expect(view([])).toBe('');
  });

  it('counts finished steps from the backend trace', () => {
    expect(traceAt([])).toBe(0);
    expect(traceAt([step('understand')])).toBe(1);
    expect(traceAt([step('understand'), step('tool'), step('tool')])).toBe(2);
    expect(traceAt([step('understand'), step('tool'), step('compose')])).toBe(3);
    expect(traceAt([step('validate')])).toBe(4);
  });

  it('digs toward the next gem but never reaches it before the step is done', () => {
    expect(digTarget(0, 4, 0)).toBe(0);
    expect(digTarget(1, 4, 60_000)).toBeLessThan(2 / 4);
    expect(digTarget(1, 4, 60_000)).toBeGreaterThan(1.8 / 4);
    expect(digTarget(4, 4, 0)).toBe(1);
  });

  it('shows the question and the digging mole with the backend step while exploring, without the AI label or memo box', () => {
    const h = html({ phase: 'exploring', label: '봄 과일', state: 'running', trace: [step('understand'), step('tool'), step('compose')] });
    expect(h).toContain('봄 과일');
    expect(h).toContain('탐험 중');
    expect(h).toContain('class="fa-dig"');
    expect(h).toMatch(/aria-current="step"><span class="dot" aria-hidden="true"><\/span>숫자 확인/);
    expect(h).toMatch(/답 쓰기<span class="dig-check"> ✓<\/span>/);
    expect(h).not.toContain(AI_LABEL);
    expect(h).not.toContain('메모 반영');
  });

  it('labels the answer, links candidates, and numbers evidence in table order with screen names', () => {
    const h = html({ phase: 'done', label: '봄 과일', data: data() });
    expect(h).toContain(AI_LABEL);
    expect(h).toContain('딸기는 도매 거래량이 작년보다 늘었어요.');
    expect(h).toContain('href="#/intel/F01"');
    // E2 is the second evidence row, E1 the first: the marks follow the table numbers.
    expect(h.indexOf('[2]')).toBeLessThan(h.indexOf('[1]'));
    expect(h).toContain('시장 거래량·성장률');
    expect(h).toContain('2025-11 ~ 2026-10');
    expect(h).toContain(NOT_ADVICE);
    expect(h).toMatch(/caution__badge">주의<\/span><span>문서 검색은 아직 지원하지 않아요<\/span>/);
    expect(h).not.toContain(NOT_VALIDATED);
  });

  it('says so when an answer names no candidate', () => {
    const h = html({ phase: 'done', label: 'q', data: data({ result: result({ candidates: [] }) }) });
    expect(h).toContain(NO_CANDIDATES);
    expect(h).not.toContain(NOT_ADVICE);
  });

  it('shows the backend answer for out of scope or no match, without a candidate list', () => {
    const h = html({ phase: 'done', label: 'q', data: data({ result: result({ outcome: 'out_of_scope', answer: '판매량 예측은 하지 않아요. 도입 시뮬레이션을 써 보세요.', candidates: [] }) }) });
    expect(h).toContain('도입 시뮬레이션을 써 보세요.');
    expect(h).not.toContain('살펴볼 후보');
  });

  it('says when the AI wording failed the check and fixed text is shown', () => {
    const h = html({ phase: 'done', label: 'q', data: data({ result: result({ validated: false, fallback_reason: 'AI 답변 형식이 올바르지 않음' }) }) });
    expect(h).toContain(`${NOT_VALIDATED} (AI 답변 형식이 올바르지 않음)`);
  });

  it('shows a failed run in plain words, and the not-connected notice without an alert', () => {
    expect(html({ phase: 'done', label: 'q', data: data({ state: 'failed', result: null, error: { code: 'llm_not_configured', message: 'x' } }) })).toContain(
      ERROR_TEXT.llm_not_configured,
    );
    expect(html({ phase: 'done', label: 'q', data: data({ state: 'failed', result: null, error: { code: 'internal_error', message: '이전 결과를 찾을 수 없어요. 다시 질문해 주세요.' } }) })).toContain(
      '이전 결과를 찾을 수 없어요. 다시 질문해 주세요.',
    );
    const h = html({ phase: 'error', label: 'q', unavailable: true, message: RESEARCH_UNAVAILABLE });
    expect(h).toContain(RESEARCH_UNAVAILABLE);
    expect(h).not.toContain('role="alert"');
    expect(h).not.toContain('메모 반영');
  });

  it('marks evidence with buttons, not #links the hash router would read as a screen (fe #53, 이선진)', () => {
    const h = html({ phase: 'done', label: '봄 과일', data: data() });
    expect(h).toContain('<button type="button" class="rs-ref"');
    expect(h).not.toMatch(/href="#rs-ev/);
  });

  it('gives each answer its own evidence row ids, so answer 2 does not point at answer 1', () => {
    const h = view([
      turn({ phase: 'done', label: '봄 과일', data: data() }),
      turn({ phase: 'done', label: '봄 과일', data: data({ research_id: 'r2' }) }, ['메모'], 2),
    ]);
    const ids = [...h.matchAll(/<tr id="([^"]+-ev-E1)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it('keeps earlier answers in the thread, shows the memos each revision reflects, and offers the memo box', () => {
    const h = view([
      turn({ phase: 'done', label: '봄 과일', data: data() }),
      turn({ phase: 'done', label: '봄 과일', data: data({ research_id: 'r2' }) }, ['수입산은 빼 줘'], 2),
    ]);
    expect(h).toContain('답 1');
    expect(h).toContain('답 2');
    expect(h.indexOf('반영한 메모')).toBeGreaterThan(h.indexOf('답 2'));
    expect(h).toContain('<li>수입산은 빼 줘</li>');
    expect(h).toContain('메모 반영해서 새 답 받기');
    expect(h).toContain('maxLength="300"');
  });

  it('names evidence by API path and falls back to the path', () => {
    expect(evidenceName(ev('E1', '/v1/items/F01/price-index/monthly', '딸기'))).toBe('월별 가격 지수');
    expect(evidenceName(ev('E1', '/v1/briefing', null))).toBe('이번 주 브리핑');
    expect(evidenceName(ev('E1', '/v1/items/F01/new-thing', '딸기'))).toBe('/v1/items/F01/new-thing');
  });
});

describe('AI 해석 (item_interpretation)', () => {
  const interp = {
    key_findings: [{ text: '거래가 5.0% 늘었어요.', evidence_ids: ['E1'] }],
    reasons_to_review: [{ text: '관심도 다른 품목보다 높아요.', evidence_ids: ['E2'] }],
    concerns: [],
    info_needed: [{ text: '매입 원가', evidence_ids: [] }],
    next_steps: [{ text: '후보 비교에서 같이 보기', evidence_ids: [] }],
  };

  it('shows the digging mole while the interpretation runs', () => {
    const h = renderToStaticMarkup(<InterpretationBody run={{ phase: 'exploring', label: '딸기', state: 'running', trace: [] }} />);
    expect(h).toContain('해석 중');
    expect(h).toContain('class="fa-dig"');
  });

  it('asks only on the button: nothing is requested or shown before it', () => {
    const h = renderToStaticMarkup(<AiInterpretation itemId="F01" itemName="딸기" />);
    expect(h).toContain('AI 해석 보기');
    expect(h).not.toContain(AI_LABEL);
    expect(h).not.toContain('ai-board');
  });

  it('draws the five panels in the DESIGN order with evidence marks and the AI label', () => {
    const h = renderToStaticMarkup(
      <InterpretationBody run={{ phase: 'done', label: '딸기', data: data({ mode: 'item_interpretation', item_ids: ['F01'], question: null, result: result({ interpretation: interp }) }) }} />,
    );
    expect(h).toContain(AI_LABEL);
    const at = PANELS.map((p) => h.indexOf(`<h3>${p.title}</h3>`));
    expect(at.every((x) => x >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(h).toContain('거래가 5.0% 늘었어요.<button type="button" class="rs-ref" aria-label="근거 1 보기">[1]</button>');
    expect(h).toMatch(/잠재 우려<\/h3><p class="small muted">—<\/p>/);
    expect(h).toContain('구매 권고가 아니에요');
  });
});

describe('AskZone send', () => {
  it('keeps the button disabled with an empty box, and says the AI answer is unverified when sending is wired', () => {
    const wired = renderToStaticMarkup(<AskZone chipsLabel="x" questions={[]} onSend={() => {}} />);
    expect(wired).toContain('AI 응답은 검증 전이에요');
    expect(wired).toMatch(/class="send-btn" disabled=""/);
    expect(renderToStaticMarkup(<AskZone chipsLabel="x" questions={[]} />)).toContain('AI 소싱 질문은 연결 준비 중이에요.');
  });
});

// be #42 example (2026-12-29 comment, 김한승), excerpt shortened.
const DOC_EVIDENCE: EvidenceEntry = {
  evidence_id: 'E1',
  source_api: 'documents/law-food-labelling',
  item_id: null,
  fields: {
    chunk_id: 'law-food-labelling#1',
    doc_type: 'statute',
    title: '식품 등의 표시ㆍ광고에 관한 법률',
    publisher: '법제처 국가법령정보센터',
    url: 'https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=286269',
    document_date: '2026-11-27',
    version: '법률 제21707호, 시행 2026-11-27',
    section: '제8조(부당한 표시 또는 광고행위의 금지)',
    excerpt: '제8조(부당한 표시 또는 광고행위의 금지)\n① 누구든지 …',
    license_basis: 'copyright_act_art7',
    attribution: '법제처 국가법령정보센터, 식품 등의 표시ㆍ광고에 관한 법률 (법률 제21707호, 시행 2026-11-27)',
    corpus_version: 'da4-2026-12-29-1',
  },
  period: null,
  source: '법제처 국가법령정보센터',
  fetched_at: '2026-12-29',
};

describe('문서 근거 (be #42, DA4)', () => {
  it('names a document by its title and reads its fields', () => {
    expect(evidenceName(DOC_EVIDENCE)).toBe('식품 등의 표시ㆍ광고에 관한 법률');
    expect(docFields({ ...DOC_EVIDENCE, source_api: '/v1/items/F01/market' })).toBeNull();
  });

  it('links the title (https only), shows the section, attribution, date and version, and folds the excerpt', () => {
    const html = renderToStaticMarkup(<EvidenceTable evidence={[DOC_EVIDENCE]} scope="s" />);
    expect(html).toContain(
      '<a href="https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=286269" target="_blank" rel="noopener noreferrer">식품 등의 표시ㆍ광고에 관한 법률</a>',
    );
    expect(html).toContain('제8조(부당한 표시 또는 광고행위의 금지)</span>');
    expect(html).toContain('법제처 국가법령정보센터, 식품 등의 표시ㆍ광고에 관한 법률 (법률 제21707호, 시행 2026-11-27)');
    expect(html).toContain('2026-11-27<span class="rs-doc__sub">법률 제21707호, 시행 2026-11-27</span>');
    expect(html).toContain('<summary>발췌 보기</summary>');
    expect(html).not.toContain('documents/');
  });

  it('shows the title as text when the URL is not https', () => {
    const plain = { ...DOC_EVIDENCE, fields: { ...DOC_EVIDENCE.fields, url: 'javascript:alert(1)' } };
    const html = renderToStaticMarkup(<EvidenceTable evidence={[plain]} scope="s" />);
    expect(html).not.toContain('<a ');
    expect(html).toContain('식품 등의 표시ㆍ광고에 관한 법률');
  });

  it('puts — in the report status column for a document', () => {
    const html = renderToStaticMarkup(
      <EvidenceTable evidence={[DOC_EVIDENCE]} scope="s" status={() => ({ text: '충분', note: null })} />,
    );
    expect(html).not.toContain('충분');
    expect(html).toMatch(/<td>—<\/td><\/tr>/);
  });
});
