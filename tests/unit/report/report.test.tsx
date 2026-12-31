// Report page rules (J09b, fe #64, DESIGN §14.6): report items, `자료 충실도` cells from /evidence, the
// "data refreshed since the report" check, history labels, and the evidence table's status column.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { EvidenceResponse, EvidenceRow } from '../../../src/components/charts';
import {
  REFRESHED_NOTE,
  evidenceStatusCell,
  indicatorOfEvidence,
  refreshedSince,
  seoulDate,
  reportItemIds,
  reportTitle,
  summaryState,
} from '../../../src/features/report/reportLogic';
import { Answer, EvidenceTable } from '../../../src/features/research/ResearchView';
import type { EvidenceEntry, ReportSummary, ResearchData } from '../../../src/services/api/researchTypes';

const ev = (id: string, api: string, itemId: string | null): EvidenceEntry => ({
  evidence_id: id,
  source_api: api,
  item_id: itemId,
  fields: {},
  period: { from: '2025-11', to: '2026-10' },
  source: '도매시장 정산정보',
  fetched_at: '2026-12-07T00:00:00Z',
});

const row = (indicator_id: string, over: Partial<EvidenceRow> = {}): EvidenceRow => ({
  indicator_id,
  evidence_status: 'sufficient',
  na_code: null,
  na_reason: null,
  coverage_pct: 100,
  caution: false,
  evidence_note: '',
  ...over,
});

const evidence = (itemId: string, rows: EvidenceRow[]): EvidenceResponse =>
  ({ data: { item_id: itemId, item_name_ko: '딸기', rows, units: {} }, meta: { as_of: '2026-12-07', sources: [], notes: [] } }) as EvidenceResponse;

const data = (over: Partial<ResearchData> = {}): ResearchData => ({
  research_id: 'r1',
  mode: 'question',
  question: '봄에 들여올 과일',
  item_ids: ['V01'],
  state: 'completed',
  created_at: '2026-12-16T07:00:00Z',
  updated_at: '2026-12-16T07:00:10Z',
  trace: [],
  result: {
    outcome: 'answered',
    answer: '딸기는 거래가 늘었어요.',
    candidates: [
      { item_id: 'F01', item_name_ko: '딸기', summary: '거래 성장', evidence_ids: ['E1'] },
      { item_id: 'F03', item_name_ko: '참외', summary: '관심', evidence_ids: ['E2'] },
    ],
    evidence: [ev('E1', '/v1/items/F01/market', 'F01'), ev('E2', '/v1/items/F03/interest', 'F03'), ev('E3', '/v1/items/F05/price-volatility', 'F05'), ev('E4', '/v1/items', null)],
    limitations: ['관심 지수는 판매량이 아니에요.'],
    validated: true,
    fallback_reason: null,
    interpretation: null,
  },
  error: null,
  ...over,
});

describe('reportItemIds', () => {
  it('candidates first, then the question items, then evidence-only items, each once', () => {
    expect(reportItemIds(data())).toEqual(['F01', 'F03', 'V01', 'F05']);
  });
  it('no result: only the question items', () => {
    expect(reportItemIds(data({ result: null, item_ids: ['F02'] }))).toEqual(['F02']);
  });
});

describe('evidence status cell', () => {
  it('maps each analytical API to its DQ01 indicator', () => {
    expect(indicatorOfEvidence(ev('a', '/v1/items/F01/market', 'F01'))).toBe('bs01');
    expect(indicatorOfEvidence(ev('a', '/v1/items/F01/price-index/monthly', 'F01'))).toBe('bs02');
    expect(indicatorOfEvidence(ev('a', '/v1/items/F01/interest', 'F01'))).toBe('mk01_rel');
    expect(indicatorOfEvidence(ev('a', '/v1/items/F01/onset', 'F01'))).toBe('mk02_onset');
    expect(indicatorOfEvidence(ev('a', '/v1/items', null))).toBeNull();
    expect(indicatorOfEvidence(ev('a', '/v1/briefing', null))).toBeNull();
  });

  it('uses DESIGN §7 words with the note for partial and the reason for insufficient', () => {
    const e = ev('E1', '/v1/items/F01/market', 'F01');
    expect(evidenceStatusCell(e, evidence('F01', [row('bs01')]))).toEqual({ text: '충분', note: null });
    expect(evidenceStatusCell(e, evidence('F01', [row('bs01', { evidence_status: 'partial', coverage_pct: 80, evidence_note: '관측 80%' })]))).toEqual({
      text: '근거 일부',
      note: '관측 80%',
    });
    expect(evidenceStatusCell(e, evidence('F01', [row('bs01', { evidence_status: 'insufficient', na_reason: '거래 자료 부족' })]))).toEqual({
      text: '근거 부족',
      note: '거래 자료 부족',
    });
  });

  it('MK01 partial only from the low-volume caution reads 충분, like the charts (CHART_INTERFACE §5)', () => {
    const e = ev('E2', '/v1/items/F03/interest', 'F03');
    const cautionOnly = row('mk01_rel', { evidence_status: 'partial', caution: true, coverage_pct: 100, evidence_note: '저검색량' });
    expect(evidenceStatusCell(e, evidence('F03', [cautionOnly]))).toEqual({ text: '충분', note: '저검색량' });
    expect(evidenceStatusCell(ev('E1', '/v1/items/F01/market', 'F01'), evidence('F01', [row('bs01')]))).toEqual({ text: '충분', note: null });
    // 충분 shows why, from the server's evidence_note (2026-12-29, 혜인).
    expect(evidenceStatusCell(ev('E1', '/v1/items/F01/market', 'F01'), evidence('F01', [row('bs01', { evidence_note: '관측 24/24개월' })]))).toEqual({
      text: '충분',
      note: '관측 24/24개월',
    });
    const realPartial = row('mk01_rel', { evidence_status: 'partial', caution: true, coverage_pct: 90, evidence_note: '관측 90%' });
    expect(evidenceStatusCell(e, evidence('F03', [realPartial]))?.text).toBe('근거 일부');
  });

  it('no indicator, evidence not loaded, or another item → no cell', () => {
    expect(evidenceStatusCell(ev('E4', '/v1/items', null), evidence('F01', [row('bs01')]))).toBeNull();
    expect(evidenceStatusCell(ev('E1', '/v1/items/F01/market', 'F01'), null)).toBeNull();
    expect(evidenceStatusCell(ev('E1', '/v1/items/F01/market', 'F01'), evidence('F02', [row('bs01')]))).toBeNull();
  });
});

describe('refreshedSince', () => {
  it('true only when today’s data date is after the report date', () => {
    expect(refreshedSince('2026-12-07T09:00:00Z', '2026-12-28')).toBe(true);
    expect(refreshedSince('2026-12-07T09:00:00Z', '2026-12-07')).toBe(false);
    expect(refreshedSince('2026-12-07', '2026-12-02')).toBe(false);
    expect(refreshedSince(null, '2026-12-28')).toBe(false);
    expect(refreshedSince('2026-12-07', null)).toBe(false);
  });
  it('note text', () => {
    expect(REFRESHED_NOTE).toBe('리포트 작성 뒤 데이터가 갱신됐어요.');
  });
});

describe('history labels', () => {
  const s = (over: Partial<ReportSummary>): ReportSummary => ({
    research_id: 'r1',
    mode: 'question',
    question: '봄 과일',
    item_ids: [],
    parent_research_id: null,
    state: 'completed',
    outcome: 'answered',
    validated: true,
    created_at: '2026-12-16T07:00:00Z',
    updated_at: '2026-12-16T07:00:10Z',
    ...over,
  });
  it('state words', () => {
    expect(summaryState(s({}))).toBe('답변 완료');
    expect(summaryState(s({ state: 'running', outcome: null }))).toBe('탐험 중');
    expect(summaryState(s({ state: 'failed', outcome: null }))).toBe('끝내지 못함');
    expect(summaryState(s({ outcome: 'no_match' }))).toBe('맞는 품목 없음');
  });
  it('title: the question, or AI 해석 with the item name', () => {
    expect(reportTitle({ mode: 'question', question: '봄 과일' })).toBe('봄 과일');
    expect(reportTitle({ mode: 'item_interpretation', question: null }, '딸기')).toBe('AI 해석 · 딸기');
  });
});

describe('evidence table status column (report only)', () => {
  const list = [ev('E1', '/v1/items/F01/market', 'F01')];
  it('AI 소싱 answers keep the table without the column', () => {
    const html = renderToStaticMarkup(<EvidenceTable evidence={list} scope="s" />);
    expect(html).not.toContain('자료 충실도');
  });
  it('report adds the column, the reason under the status, and the footer', () => {
    const html = renderToStaticMarkup(
      <EvidenceTable evidence={list} scope="s" status={() => ({ text: '근거 일부', note: '관측 80%' })} footer={<p>{REFRESHED_NOTE}</p>} />,
    );
    expect(html).toContain('<th scope="col">자료 충실도</th>');
    expect(html).toContain('data-evidence-status="근거 일부"');
    expect(html).toContain('근거 일부<span class="rs-status__why">관측 80%</span>');
    expect(html).not.toContain('title=');
    expect(html).toContain(REFRESHED_NOTE);
  });
  it('Answer puts the report block between the candidates and the evidence table', () => {
    const html = renderToStaticMarkup(<Answer data={data()} afterCandidates={<section id="bands">띠</section>} />);
    const cands = html.indexOf('살펴볼 후보');
    const bands = html.indexOf('id="bands"');
    const table = html.indexOf('근거 자료·출처');
    expect(cands).toBeGreaterThan(-1);
    expect(bands).toBeGreaterThan(cands);
    expect(table).toBeGreaterThan(bands);
  });
});

describe('seoulDate (fe #94 review: a record saved before 09:00 KST kept the day before)', () => {
  it('uses the Korean date, not the UTC one', () => {
    expect(seoulDate(new Date('2026-12-31T08:30:00+09:00'))).toBe('2026-12-31');
    expect(seoulDate(new Date('2026-12-30T23:59:00+09:00'))).toBe('2026-12-30');
    expect(seoulDate(new Date('2027-01-01T00:05:00+09:00'))).toBe('2027-01-01');
  });
});
