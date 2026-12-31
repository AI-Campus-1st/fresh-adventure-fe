// 소싱 등급 구역 (DESIGN §14.3 4-1, SG01 v0.1 be #28). Fake values only: item-level grades are not published in tests.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GRADE_HIDDEN, GRADE_MEANING, GradeSection, gradeTitle, gradeView } from '../../../src/features/intel/GradeSection';
import { inputsLine } from '../../../src/features/report/ReportDoc';
import type { GradeBody, ItemGrade } from '../../../src/services/api/gradeTypes';

const cohort: ItemGrade['cohort'] = {
  method_version: 'sg01-v0.1',
  status: 'graded',
  cohort_size: 15,
  min_cohort: 5,
  cut_method: 'quantile',
  levels: ['S', 'A', 'B', 'C', 'D'],
  constant_inputs: [],
  inputs: [],
};

const comp = (input_id: 'bs01' | 'bs02' | 'mk01_rel', over: Partial<ItemGrade['components'][number]> = {}) => ({
  input_id,
  field: 'f',
  value: 10,
  status: 'available' as const,
  na_reason: null,
  percentile: 50,
  direction: input_id === 'bs02' ? ('lower_is_preferred' as const) : ('higher_is_preferred' as const),
  period: { from: '2025-11', to: '2026-10' },
  compared_with: null,
  evidence_status: 'sufficient' as const,
  source: '출처',
  fetched_at: null,
  ...over,
});

const body = (over: Partial<ItemGrade> = {}): GradeBody => ({
  data: {
    item_id: 'X1',
    item_name_ko: '가짜',
    status: 'available',
    na_codes: [],
    na_reason: null,
    grade: 'B',
    score: 50,
    components: [comp('bs01'), comp('bs02', { value: 12.5 }), comp('mk01_rel', { evidence_status: 'partial' })],
    flags: [{ input_id: 'mk01_rel', kind: 'partial_evidence', reason: '지표 주의 표시: 저검색량' }],
    cohort,
    units: {},
    ...over,
  },
  meta: { as_of: null, sources: [], notes: ['명세 승인 전 · 경계 미확정'] },
});

/** /evidence failed: the radar still draws, keeping the partial mark. */
const NOEV = { state: 'error', status: 500, message: 'x' } as const;
const html = (b: GradeBody) => renderToStaticMarkup(<GradeSection grade={{ state: 'ok', body: b }} evidence={NOEV} />);

describe('소싱 등급 구역', () => {
  it('shows the badge, its meaning, the score, and keeps the backend note visible', () => {
    const h = html(body());
    expect(h).toMatch(/class="grade grade-B lg"[^>]*>B<\/span>/);
    expect(h).toContain(GRADE_MEANING.B);
    // The section wrapper must not reuse the badge class `.grade` (24px chip): that clipped the whole section.
    expect(h.startsWith('<div class="grade-sec">')).toBe(true);
    expect(h).toContain('종합 점수 50.0 / 100');
    expect(h).toContain('명세 승인 전 · 경계 미확정');
  });

  it('puts the cohort size above the table and one row per input with direction, percentile and evidence', () => {
    const h = html(body());
    expect(h).toContain('등급을 받은 품목 15개 기준');
    // Above the table. Check that the text is there first: a missing text gives -1, which is always less.
    const cohortAt = h.indexOf('품목 15개 기준');
    expect(cohortAt).toBeGreaterThan(-1);
    expect(cohortAt).toBeLessThan(h.indexOf('<table'));
    expect(h).toContain('가격 변동성');
    expect(h).toContain('12.5%');
    expect(h).toContain('낮을수록 우선');
    expect(h).toContain('+10.0%');
    expect(h).toContain('근거 일부');
  });

  it('does not show MK01 rel_caution reasons here (main #119 D2)', () => {
    expect(html(body())).not.toContain('저검색량');
  });

  it("puts the radar marks' reasons under 근거, since the 4-1 radar has no tooltip (민지 리뷰 12/31 2번)", () => {
    const b = body({ flags: [{ input_id: 'bs01', kind: 'caution', reason: '거래량이 적은 주가 많아요' }, { input_id: 'mk01_rel', kind: 'partial_evidence', reason: '지표 주의 표시: 저검색량' }] } as never);
    const h = html(b);
    expect(h).toContain('주의: 거래량이 적은 주가 많아요');
    expect(h).toMatch(/>근거 일부<\/div>/);
    expect(h).not.toContain('저검색량');
  });

  it('shows N/A with the backend reason, not as a low grade', () => {
    const h = html(body({ status: 'na', grade: null, score: null, na_reason: '도매시장 거래 성장률 값이 없어요' }));
    expect(h).toContain('grade grade-NA');
    expect(h).toContain('도매시장 거래 성장률 값이 없어요');
    expect(h).not.toMatch(/grade grade-[SABCD]/);
  });

  it('says the inputs are missing on 404', () => {
    const h = renderToStaticMarkup(<GradeSection grade={{ state: 'error', status: 404, message: 'x' } as never} evidence={NOEV} />);
    expect(h).toContain('소싱 등급 입력이 아직 없어요');
  });
});

describe('소싱 등급 구역 after V4 (main #159 §6 (b), be #37)', () => {
  const hiddenCohort = { ...cohort, display: 'inputs_only' as const, display_reason: '가중치에 따라 순위가 크게 바뀌어 등급과 종합점수는 표시하지 않아요' };
  const hidden = (over: Partial<ItemGrade> = {}) =>
    body({ grade: null, score: null, cohort: hiddenCohort, ...over });

  it('shows no badge, no meaning and no composite score', () => {
    const h = renderToStaticMarkup(
      <GradeSection grade={{ state: 'ok', body: { ...hidden(), meta: { as_of: null, sources: [], notes: [hiddenCohort.display_reason] } } }} evidence={NOEV} />,
    );
    expect(h).not.toContain('지표마다 따로 봐요');
    expect(h).not.toMatch(/class="grade grade-/);
    expect(h).not.toContain('종합 점수');
    expect(h).not.toContain('근거 부족');
    expect(h).not.toContain('같은 비중');
    // the backend reason takes the badge's place once (DESIGN §2.5, fe #94 review), not again as the chart note
    expect(h.split('가중치에 따라').length - 1).toBe(1);
  });

  it('keeps the per-input table with percentiles, read among the compared items', () => {
    const h = html(hidden());
    expect(h).toContain('비교한 품목 15개 기준 · 점수나 순위가 아니에요');
    expect(h).toContain('<table');
    expect(h).toContain('50.0');
    expect(h).toContain('백분위는 구매 추천이 아니에요');
  });

  it('gives an N/A item its reason without a N/A badge', () => {
    const h = html(hidden({ status: 'na', na_reason: '도매시장 거래 성장률 값이 없어요' }));
    expect(h).toContain('도매시장 거래 성장률 값이 없어요');
    expect(h).not.toContain('grade grade-NA');
  });

  it('treats a backend without display as full, and falls back to a plain reason', () => {
    expect(gradeView(cohort)).toEqual({ grade: true, score: true, reason: null });
    expect(gradeView({ ...cohort, display: 'inputs_only' })).toEqual({ grade: false, score: false, reason: GRADE_HIDDEN });
    expect(gradeView({ ...cohort, display: 'score_only', display_reason: 'x' })).toEqual({ grade: false, score: true, reason: 'x' });
  });

  it('writes one item as its input values with percentiles for the report', () => {
    const line = inputsLine(hidden().data.components);
    expect(line).toBe('거래 성장률 +10.0% (백분위 50.0) · 가격 변동성 12.5% (백분위 50.0) · 지속 관심 (3개월) +10.0% (백분위 50.0)');
  });
  it('writes percentiles to one decimal, as the 4-1 table does', () => {
    const line = inputsLine([comp('bs01', { percentile: 100 / 14 })]);
    expect(line).toBe('거래 성장률 +10.0% (백분위 7.1)');
  });

  it('titles the 4-1 section 소싱 지표 only under inputs_only, like be #37', () => {
    expect(gradeTitle({ state: 'ok', body: hidden() })).toBe('소싱 지표');
    expect(gradeTitle({ state: 'ok', body: body() })).toBe('소싱 등급');
    expect(gradeTitle({ state: 'ok', body: body({ cohort: { ...cohort, display: 'score_only' } }) })).toBe('소싱 등급');
    expect(gradeTitle({ state: 'loading' })).toBe('소싱 등급');
  });
});
