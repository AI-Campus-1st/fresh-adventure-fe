// 초안·리포트 본문 (AI02, [Proposed] shape from 김한승 fe #64 07:04; DESIGN §14.6): section order, the 초안 view with
// 리포트 생성하기, and the report sections (AI paragraphs with [n], 소싱 등급 설명 and 근거 자료·출처 drawn by the screen,
// `limitations` as 주의 rows in 리스크·한계). Changes with the be report PR.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { OutlineView, ReportDoc } from '../../../src/features/report/ReportDoc';
import { MODE_TAG, REPORT_ORDER_MULTI, SECTION_ORDER, orderSections, periodText, reportItemIds, reportTitle } from '../../../src/features/report/reportLogic';
import type {
  EvidenceEntry,
  ReportSectionKey,
  ReportSectionSource,
  ResearchData,
} from '../../../src/services/api/researchTypes';

const TITLES: Record<ReportSectionKey, string> = {
  summary: '요약',
  comparison: '후보 비교 요약',
  items: '품목 요약',
  business: '비즈니스 분석',
  marketing: '마케팅 분석',
  grade: '소싱 등급 설명',
  evidence: '근거 자료·출처',
  risks: '리스크·한계',
  next_steps: '추가 조사 권장',
  conclusion: '결론',
};
const sourceOf = (k: ReportSectionKey): ReportSectionSource => (k === 'grade' ? 'grade_api' : k === 'evidence' ? 'evidence' : 'ai');

const ev = (id: string, itemId: string): EvidenceEntry => ({
  evidence_id: id,
  source_api: `/v1/items/${itemId}/market`,
  item_id: itemId,
  fields: {},
  period: { from: '2025-11', to: '2026-10' },
  source: '도매시장 정산정보',
  fetched_at: '2026-12-07T00:00:00Z',
});

const base = (over: Partial<ResearchData>): ResearchData => ({
  research_id: 'r1',
  mode: 'draft',
  question: '봄에 들여올 과일',
  item_ids: ['F01'],
  parent_research_id: null,
  state: 'completed',
  created_at: '2026-12-22T06:00:00Z',
  updated_at: '2026-12-22T06:00:10Z',
  trace: [],
  result: null,
  error: null,
  ...over,
});

const common = {
  outcome: 'answered' as const,
  candidates: [],
  evidence: [ev('E1', 'F01'), ev('E2', 'F03')],
  limitations: ['관심 지수는 판매량이 아니에요.'],
  validated: true,
  fallback_reason: null,
};

// Sections arrive out of order on purpose: the screen sorts them.
const keys = [...SECTION_ORDER].reverse();

const draft = base({
  result: {
    ...common,
    outline: {
      understood: '봄 시즌 과일 신규 후보',
      period: { from: '2025-11', to: '2026-10' },
      sections: keys.map((key) => ({
        key,
        title: TITLES[key],
        source: sourceOf(key),
        plan: `${TITLES[key]} 계획`,
        points: sourceOf(key) === 'ai' ? ['딸기: 거래 성장'] : [],
        item_ids: ['F01', 'F03'],
      })),
    },
  },
});

const report = base({
  research_id: 'r2',
  mode: 'report',
  parent_research_id: 'r1',
  result: {
    ...common,
    report: {
      title: '봄 과일 후보 검토',
      understood: '봄 시즌 과일 신규 후보',
      period: { from: '2025-11', to: '2026-10' },
      sections: keys.map((key) => ({
        key,
        title: TITLES[key],
        source: sourceOf(key),
        item_ids: ['F01', 'F03'],
        paragraphs: sourceOf(key) === 'ai' ? [{ text: `${TITLES[key]} 문단`, evidence_ids: ['E2'] }] : [],
      })),
    },
  },
});

const sectionsOf = (html: string) => [...html.matchAll(/data-section="([a-z_]+)"/g)].map((m) => m[1]);

describe('report logic for AI02 records', () => {
  it('orders sections by the fixed 10, unknown keys last', () => {
    const got = orderSections([{ key: 'conclusion' }, { key: 'zzz' }, { key: 'summary' }, { key: 'grade' }]).map((s) => s.key);
    expect(got).toEqual(['summary', 'grade', 'conclusion', 'zzz']);
  });
  it('period text, and - when the server sent none', () => {
    expect(periodText({ from: '2025-11', to: '2026-10' })).toBe('2025-11 ~ 2026-10');
    expect(periodText(null)).toBe('-');
  });
  it('report title first, then the question', () => {
    expect(reportTitle({ mode: 'report', question: 'q', reportTitle: '봄 과일 후보 검토' })).toBe('봄 과일 후보 검토');
    expect(reportTitle({ mode: 'draft', question: 'q', reportTitle: null })).toBe('q');
  });
  it('history tags only the AI02 steps', () => {
    expect(MODE_TAG.draft).toBe('초안');
    expect(MODE_TAG.report).toBe('리포트');
    expect(MODE_TAG.question).toBeUndefined();
  });
  it('report items include section items', () => {
    expect(reportItemIds(report)).toEqual(['F01', 'F03']);
  });
});

describe('초안 (outline)', () => {
  const html = renderToStaticMarkup(<OutlineView data={draft} onGenerate={() => {}} generating={false} generateError={null} />);
  it('10 sections in the fixed order, numbered', () => {
    expect(sectionsOf(html)).toEqual([...SECTION_ORDER]);
    expect(html).toContain('<span class="rp-sec__no">1</span>요약');
    expect(html).toContain('<span class="rp-sec__no">10</span>결론');
  });
  it('cream box with understood and period', () => {
    expect(html).toContain('이렇게 이해했어요');
    expect(html).toContain('봄 시즌 과일 신규 후보');
    expect(html).toContain('2025-11 ~ 2026-10');
  });
  it('grade and evidence sections say what the report adds, no 해당 없음', () => {
    const grade = html.split('data-section="grade"')[1]!.split('data-section="evidence"')[0]!;
    expect(grade).toContain('생성하면 + 품목별 소싱 등급 API 값 (보이는 범위는 위 계획 줄과 같아요)');
    expect(grade).not.toContain('해당 없음');
  });
  it('리포트 생성하기 enabled for an answered draft, disabled otherwise', () => {
    expect(html).toMatch(/<button[^>]*data-testid="report-generate"[^>]*>리포트 생성하기/);
    expect(html).not.toMatch(/data-testid="report-generate"[^>]*disabled/);
    const no = renderToStaticMarkup(
      <OutlineView data={{ ...draft, result: { ...draft.result!, outcome: 'no_match' } }} onGenerate={() => {}} generating={false} generateError={null} />,
    );
    expect(no).toMatch(/disabled=""[^>]*data-testid="report-generate"|data-testid="report-generate"[^>]*disabled/);
    expect(no).toContain('질문에 맞는 품목을 찾지 못해서 리포트로 만들 수 없어요');
  });
});

describe('리포트 (report sections)', () => {
  const html = renderToStaticMarkup(
    <ReportDoc data={report} items={{ state: 'idle' }} status={() => ({ text: '충분', note: null })} evidenceFooter={<p>자료 충실도는 지금 데이터 기준이에요.</p>} refreshedLine={null} />,
  );
  it('여러 품목: 결론부터, 후보 비교 화면 순서(비교 → 소싱 지표), 핵심 숫자 표는 후보 비교 안, 근거 자료는 맨 끝 (1/2)', () => {
    expect(sectionsOf(html)).toEqual([...REPORT_ORDER_MULTI]);
    expect(html).toContain('<span class="rp-sec__no">1</span>결론');
    const cmp = html.split('data-section="comparison"')[1]!.split('data-section="grade"')[0]!;
    expect(cmp).toContain('rp-nums');
  });
  it('AI paragraphs carry [n] by the evidence table row', () => {
    expect(html).toContain('요약 문단');
    expect(html).toContain('aria-label="근거 2 보기"');
  });
  it('grade and evidence are drawn by the screen, not AI text', () => {
    expect(html).toContain('data-testid="report-grades"');
    expect(html).toContain('<th scope="col">자료 충실도</th>');
    expect(html).toContain('자료 충실도는 지금 데이터 기준이에요.');
  });
  it('리스크·한계: limitations as 주의 rows, then the AI paragraphs', () => {
    const risks = html.split('data-section="risks"')[1]!.split('data-section="next_steps"')[0]!;
    expect(risks.indexOf('주의')).toBeLessThan(risks.indexOf('리스크·한계 문단'));
  });
  it('not-advice line under the summary', () => {
    const summary = html.split('data-section="summary"')[1]!.split('data-section="comparison"')[0]!;
    expect(summary).toContain('구매 추천이 아니에요');
  });
});
