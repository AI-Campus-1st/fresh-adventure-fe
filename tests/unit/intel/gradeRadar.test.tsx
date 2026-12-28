// Screen side of the C6 radar (DESIGN §8.6·§14.3·§14.4 7, fe #84). Values are invented for the test.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GradeSection } from '../../../src/features/intel/GradeSection';
import { compareRadar, singleRadar } from '../../../src/features/intel/gradeRadar';
import { radarTitle } from '../../../src/pages/ComparePage';
import type { GradeBody, ItemGrade } from '../../../src/services/api/gradeTypes';
import type { EvidenceBody } from '../../../src/services/api/intelTypes';

const UNITS = { score: 'score', percentile: 'percentile', bs01: 'pct', bs02: 'pct', mk01_rel: 'pct' };

const cohort = (display?: 'inputs_only' | 'full'): ItemGrade['cohort'] => ({
  method_version: 'sg01-v0.1',
  ...(display ? { display } : {}),
  status: 'graded',
  cohort_size: 14,
  min_cohort: 5,
  cut_method: 'quantile',
  levels: ['S', 'A', 'B', 'C', 'D'],
  constant_inputs: [],
  inputs: [],
});

const comp = (input_id: 'bs01' | 'bs02' | 'mk01_rel', percentile: number | null) => ({
  input_id,
  field: 'f',
  value: percentile === null ? null : 10,
  status: percentile === null ? ('na' as const) : ('available' as const),
  na_reason: percentile === null ? '지표 사유' : null,
  percentile,
  direction: input_id === 'bs02' ? ('lower_is_preferred' as const) : ('higher_is_preferred' as const),
  period: { from: '2025-11', to: '2026-10' },
  compared_with: null,
  evidence_status: 'sufficient' as const,
  source: '출처',
  fetched_at: null,
});

const grade = (id: string, name: string, p: [number | null, number | null, number | null], display?: 'inputs_only'): GradeBody => {
  const ok = p.every((x) => x !== null);
  return {
    data: {
      item_id: id,
      item_name_ko: name,
      status: ok ? 'available' : 'na',
      na_codes: [],
      na_reason: ok ? null : '입력 지표 N/A',
      grade: null,
      score: null,
      components: [comp('bs01', p[0]), comp('bs02', p[1]), comp('mk01_rel', p[2])],
      flags: [{ input_id: 'mk01_rel', kind: 'partial_evidence', reason: '지표 주의 표시: 저검색량' }],
      cohort: cohort(display),
      units: UNITS,
    },
    meta: { as_of: '2026-12-15', sources: [`출처 ${id}`], notes: [] },
  };
};

/** /evidence with the mk01_rel row: low search volume alone (all weeks observed) drops `근거 일부`. */
const evidence = (id: string, coverage: number): EvidenceBody =>
  ({
    data: {
      item_id: id,
      item_name_ko: id,
      rows: [{ indicator_id: 'mk01_rel', evidence_status: 'partial', na_code: null, na_reason: null, coverage_pct: coverage, caution: true, evidence_note: 'n' }],
      units: {},
    },
    meta: { as_of: null, sources: [], notes: [] },
  }) as unknown as EvidenceBody;

const marks = (b: ReturnType<typeof singleRadar>) => (b.ok ? b.props.series.map((s) => s.axes[2]!.marks) : b.message);

describe('4-1 radar (singleRadar)', () => {
  it('draws under inputs_only too, with the cohort size for the guide line', () => {
    const b = singleRadar(grade('F01', '가', [50, 25, 75], 'inputs_only'), null);
    expect(b.ok).toBe(true);
    if (!b.ok) return;
    expect(b.props.variant).toBe('single');
    expect(b.props.cohortSize).toBe(14);
    expect(b.props.ariaLabel).toBe('소싱 지표 백분위 레이더: 가');
    expect(b.props.series[0]!.drawable).toBe(true);
  });

  it('drops `근거 일부` only when /evidence shows low search volume alone; keeps it when /evidence failed', () => {
    expect(marks(singleRadar(grade('F01', '가', [50, 25, 75]), evidence('F01', 100)))).toEqual([[]]);
    expect(marks(singleRadar(grade('F01', '가', [50, 25, 75]), evidence('F01', 80)))).toEqual([['partial_evidence']]);
    expect(marks(singleRadar(grade('F01', '가', [50, 25, 75]), null))).toEqual([['partial_evidence']]);
  });

  it('sits in the 4-1 section, and an N/A item shows its reason in the chart place', () => {
    const h = renderToStaticMarkup(<GradeSection grade={{ state: 'ok', body: grade('V01', '다', [null, 40, 60]) }} evidence={{ state: 'ok', body: evidence('V01', 100) }} />);
    expect(h).toContain('class="grade__radar"');
    expect(h).toContain('data-testid="intel-c6"');
    expect(h).toContain('fa-radar__na');
    expect(h).toContain('입력 지표 N/A');
  });

  it('waits for /evidence before drawing, so the mark does not flash', () => {
    const h = renderToStaticMarkup(<GradeSection grade={{ state: 'ok', body: grade('F01', '가', [50, 25, 75]) }} evidence={{ state: 'loading' }} />);
    expect(h).not.toContain('intel-c6');
    expect(h).toContain('불러오는 중이에요.');
  });
});

describe('후보 비교 radar (compareRadar)', () => {
  it('keeps chip order for the slots and joins the sources', () => {
    const b = compareRadar([
      { grade: grade('F02', '나', [100, 0, 50]), evidence: null },
      { grade: grade('F01', '가', [50, 25, 75]), evidence: evidence('F01', 100) },
    ]);
    expect(b.ok).toBe(true);
    if (!b.ok) return;
    expect(b.props.series.map((s) => [s.itemId, s.slot])).toEqual([['F02', 0], ['F01', 1]]);
    expect(b.props.series.map((s) => s.axes[2]!.marks)).toEqual([['partial_evidence'], []]);
    expect(b.props.meta.source).toBe('출처 F02 · 출처 F01');
    expect(b.props.testId).toBe('cmp-c6');
  });

  it('turns an adapter error into a message instead of breaking the page', () => {
    const b = compareRadar([{ grade: grade('F01', '가', [50, 25, 75]), evidence: null }]);
    expect(b).toEqual({ ok: false, message: 'GradeRadar compare takes 2–4 items, got 1' });
  });

  it('titles §14.4 7 by the grade view', () => {
    expect(radarTitle({ grade: false, score: false, reason: 'x' })).toBe('소싱 지표 레이더');
    expect(radarTitle({ grade: true, score: true, reason: null })).toBe('소싱 등급 레이더');
    expect(radarTitle(null)).toBe('소싱 등급 레이더');
  });
});
