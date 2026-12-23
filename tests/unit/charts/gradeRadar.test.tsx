// C6 GradeRadar: adapter, ECharts option and component (CHART_INTERFACE §4 C6, §6; DESIGN §8.6).
// Percentiles, values and the cohort size below are invented for the tests, not mart values: per-item grade inputs
// are not written in this public repository (ANALYTICS §2.8). Shapes follow be app/schemas/grade.py.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { RADAR_AXES, radarGuide, toGradeRadar } from '../../../src/components/charts/adapters';
import type {
  EvidenceRow,
  GradeComponentApi,
  GradeFlagApi,
  GradesResponse,
  ItemGradeApi,
  ItemGradeResponse,
} from '../../../src/components/charts/apiTypes';
import { GradeRadar } from '../../../src/components/charts/GradeRadar';
import { RADAR_FILL, gradeRadarOption, radarAxisMarks } from '../../../src/components/charts/options';
import { PALETTE } from '../../../src/components/charts/theme';

const UNITS = { score: 'score', percentile: 'percentile', bs01: 'pct', bs02: 'pct', mk01_rel: 'pct' };
const META = { as_of: '2026-12-15', sources: ['aT 정산정보', 'KAMIS', 'NAVER DataLab'], notes: ['명세 승인 전 · 경계 미확정'] };

function comp(input_id: GradeComponentApi['input_id'], percentile: number | null, value: number | null): GradeComponentApi {
  const period =
    input_id === 'bs01'
      ? { from: '2025-11', to: '2026-10' }
      : input_id === 'bs02'
        ? { from: '2024-12', to: '2026-11' }
        : { from: '2026-08', to: '2026-10' };
  return {
    input_id,
    value,
    status: value === null ? 'na' : 'available',
    na_reason: value === null ? '지표 사유' : null,
    percentile,
    period,
    compared_with: null,
    evidence_status: 'sufficient',
    source: 'src',
    fetched_at: '2026-12-02',
  };
}

function item(id: string, name: string, p: [number | null, number | null, number | null], flags: GradeFlagApi[] = []): ItemGradeApi {
  const graded = p.every((x) => x !== null);
  return {
    item_id: id,
    item_name_ko: name,
    status: graded ? 'available' : 'na',
    na_reason: graded ? null : '입력 지표 N/A',
    // components arrive in any order; the adapter places them by input_id
    components: [comp('mk01_rel', p[2], p[2] === null ? null : 3.5), comp('bs01', p[0], p[0] === null ? null : -2.5), comp('bs02', p[1], p[1] === null ? null : 12.25)],
    flags,
  };
}

const COHORT = { status: 'graded' as const, cohort_size: 12 };
const one = (it: ItemGradeApi): ItemGradeResponse => ({ data: { ...it, cohort: COHORT, units: UNITS }, meta: META });
// V4 option (b) (be #37): grade and score are null, the per-input percentiles stay. Reason text invented for the test.
const COHORT_B = { ...COHORT, display: 'inputs_only' as const, display_reason: '표시 안 하는 이유' };
const oneB = (it: ItemGradeApi): ItemGradeResponse => ({ data: { ...it, cohort: COHORT_B, units: UNITS }, meta: META });
const many = (items: ItemGradeApi[]): GradesResponse => ({ data: { cohort: COHORT, items, units: UNITS }, meta: META });

const A = item('F01', '품목가', [50, 25, 75]);
const B = item('F02', '품목나', [100, 0, 50]);
const C = item('V01', '품목다', [null, 40, 60]);

const ev = (status: EvidenceRow['evidence_status'], caution: boolean, coverage: number): EvidenceRow => ({
  indicator_id: 'mk01_rel',
  evidence_status: status,
  na_code: null,
  na_reason: null,
  coverage_pct: coverage,
  caution,
  evidence_note: 'note',
});

describe('C6 toGradeRadar', () => {
  it('single: slot 0, axes in RADAR_AXES order, percentiles and values passed through', () => {
    const props = toGradeRadar(one(A), { variant: 'single', testId: 'grade-radar' });
    expect(props.variant).toBe('single');
    expect(props.series).toHaveLength(1);
    const s = props.series[0]!;
    expect(s.slot).toBe(0);
    expect(s.drawable).toBe(true);
    expect(s.axes.map((a) => a.axis)).toEqual([...RADAR_AXES]);
    expect(s.axes.map((a) => a.percentile)).toEqual([50, 25, 75]);
    expect(s.axes.map((a) => a.value)).toEqual([-2.5, 12.25, 3.5]);
    expect(s.axes.every((a) => a.unitLabel === '%')).toBe(true);
    expect(props.cohortSize).toBe(12);
    expect(props.testId).toBe('grade-radar');
    // caption: sources joined, period spans the three windows, API note kept
    expect(props.meta.source).toBe('aT 정산정보 · KAMIS · NAVER DataLab');
    expect(props.meta.period).toEqual({ from: '2024-12', to: '2026-11' });
    expect(props.meta.notes).toEqual(['명세 승인 전 · 경계 미확정']);
  });

  it('an item with any N/A input is not drawable; the API reason is kept', () => {
    const s = toGradeRadar(one(C), { variant: 'single' }).series[0]!;
    expect(s.drawable).toBe(false);
    expect(s.naReason).toBe('입력 지표 N/A');
    expect(s.axes[0]).toMatchObject({ status: 'na', percentile: null, naReason: '지표 사유' });
  });

  it('a missing component becomes an N/A axis', () => {
    const it2 = { ...A, components: A.components.filter((c) => c.input_id !== 'bs02') };
    const s = toGradeRadar(one(it2), { variant: 'single' }).series[0]!;
    expect(s.axes[1]).toMatchObject({ axis: 'bs02', status: 'na', percentile: null });
    expect(s.drawable).toBe(false);
  });

  it('flags become marks of their own axis; MK01 caution is never shown', () => {
    const flags: GradeFlagApi[] = [
      { input_id: 'bs02', kind: 'caution', reason: '변동성 주의' },
      { input_id: 'mk01_rel', kind: 'caution', reason: '저검색량' },
      { input_id: 'bs01', kind: 'partial_evidence', reason: '근거 일부 사유' },
    ];
    const s = toGradeRadar(one({ ...A, flags }), { variant: 'single' }).series[0]!;
    expect(s.axes.map((a) => a.marks)).toEqual([['partial_evidence'], ['caution'], []]);
    expect(s.axes[1]!.markReasons).toEqual(['변동성 주의']);
  });

  it('MK01 partial_evidence: dropped only when /evidence shows low search volume alone', () => {
    const flags: GradeFlagApi[] = [{ input_id: 'mk01_rel', kind: 'partial_evidence', reason: 'r' }];
    const marks = (row?: EvidenceRow) =>
      toGradeRadar(one({ ...A, flags }), { variant: 'single', ...(row ? { evidence: { F01: row } } : {}) }).series[0]!.axes[2]!.marks;
    expect(marks()).toEqual(['partial_evidence']); // not checked: keep the mark
    expect(marks(ev('partial', true, 100))).toEqual([]); // caution only, all weeks observed
    expect(marks(ev('partial', true, 80))).toEqual(['partial_evidence']); // weeks missing too
    expect(marks(ev('partial', false, 80))).toEqual(['partial_evidence']);
  });

  it('compare: chip order gives the slots, never sorted by value', () => {
    const props = toGradeRadar(many([A, B, C]), { variant: 'compare', itemIds: ['V01', 'F02', 'F01'] });
    expect(props.series.map((s) => [s.itemId, s.slot])).toEqual([
      ['V01', 0],
      ['F02', 1],
      ['F01', 2],
    ]);
    expect(props.series.map((s) => s.drawable)).toEqual([false, true, true]);
  });

  it('compare: rejects 1 or 5 items, duplicates and items missing from /grades', () => {
    const r = many([A, B]);
    expect(() => toGradeRadar(r, { variant: 'compare', itemIds: ['F01'] })).toThrow(/2–4/);
    expect(() => toGradeRadar(r, { variant: 'compare', itemIds: ['F01', 'F01'] })).toThrow(/duplicate/);
    expect(() => toGradeRadar(r, { variant: 'compare', itemIds: ['F01', 'F09'] })).toThrow(/F09/);
  });

  it('fails loudly if an input unit is not pct', () => {
    const bad = { ...one(A), data: { ...one(A).data, units: { ...UNITS, bs02: 'won' } } };
    expect(() => toGradeRadar(bad, { variant: 'single' })).toThrow(/bs02/);
  });

  it('display inputs_only (V4 b): grade and score null, the same series as full', () => {
    const b = { ...A, grade: null, score: null }; // fields the adapter does not read
    const props = toGradeRadar(oneB(b), { variant: 'single' });
    expect(props.series[0]!.drawable).toBe(true);
    expect(props.series[0]!.axes.map((a) => a.percentile)).toEqual([50, 25, 75]);
    expect(props.series).toEqual(toGradeRadar(one(A), { variant: 'single' }).series);
    expect(props.cohortSize).toBe(12);
  });
});

describe('C6 gradeRadarOption', () => {
  it('three axes from the top, clockwise, grid 25·50·75·100, max 100, numbers at 50 and 100 only', () => {
    const o = gradeRadarOption(toGradeRadar(one(A), { variant: 'single' })) as any;
    expect(o.radar.startAngle).toBe(90);
    expect(o.radar.clockwise).toBe(true);
    expect(o.radar.splitNumber).toBe(4);
    expect(o.radar.indicator.map((i: any) => [i.name, i.min, i.max])).toEqual([
      ['거래 성장률', 0, 100],
      ['가격 안정성', 0, 100],
      ['지속 관심 (3개월)', 0, 100],
    ]);
    const f = o.radar.indicator[0].axisLabel.formatter;
    expect([0, 25, 50, 75, 100].map(f)).toEqual(['', '', '50', '', '100']);
    expect(o.radar.indicator[1].axisLabel).toBeUndefined();
  });

  it('single: one polygon in slot 0 colour, fill 18%, line 2px, point radius 5 with a white ring', () => {
    const o = gradeRadarOption(toGradeRadar(one(A), { variant: 'single' })) as any;
    const d = o.series[0].data;
    expect(d).toHaveLength(1);
    expect(d[0].value).toEqual([50, 25, 75]);
    expect(d[0].lineStyle).toEqual({ color: PALETTE[0], width: 2 });
    expect(d[0].areaStyle).toEqual({ color: PALETTE[0], opacity: RADAR_FILL.single });
    expect(d[0].symbolSize).toBe(10);
    expect(d[0].itemStyle).toMatchObject({ borderColor: '#ffffff', borderWidth: 2 });
  });

  it('N/A item: no polygon at all (not drawn from the other axes)', () => {
    const o = gradeRadarOption(toGradeRadar(one(C), { variant: 'single' })) as any;
    expect(o.series).toEqual([]);
  });

  it('compare: 10% fills; highlight puts that candidate last (in front), 3px and 22%, others faded without fill', () => {
    const props = toGradeRadar(many([A, B, C]), { variant: 'compare', itemIds: ['F01', 'F02', 'V01'] });
    const plain = (gradeRadarOption(props) as any).series[0].data;
    expect(plain.map((d: any) => d.name)).toEqual(['품목가', '품목나']); // V01 not drawn
    expect(plain.map((d: any) => d.areaStyle.opacity)).toEqual([RADAR_FILL.compare, RADAR_FILL.compare]);
    const hi = (gradeRadarOption(props, 0) as any).series[0].data;
    expect(hi.map((d: any) => d.name)).toEqual(['품목나', '품목가']);
    expect(hi[1].lineStyle.width).toBe(3);
    expect(hi[1].areaStyle.opacity).toBe(RADAR_FILL.highlighted);
    expect(hi[0].areaStyle.opacity).toBe(0);
    expect(hi[0].lineStyle.color).not.toBe(PALETTE[1]);
  });

  it('axis names carry the drawn items marks as small grey text', () => {
    const flagged = { ...A, flags: [{ input_id: 'bs02' as const, kind: 'caution' as const, reason: null }] };
    const props = toGradeRadar(one(flagged), { variant: 'single' });
    expect(radarAxisMarks(props.series)).toEqual({ bs01: [], bs02: ['caution'], mk01_rel: [] });
    const o = gradeRadarOption(props) as any;
    expect(o.radar.indicator[1].name).toBe('가격 안정성\n{mark|· 주의}');
  });

  it('tooltip: item, each axis with percentile, original value with its own name, and period', () => {
    const o = gradeRadarOption(toGradeRadar(one(A), { variant: 'single' })) as any;
    const html: string = o.series[0].data[0].tooltip.formatter();
    expect(html).toContain('품목가');
    expect(html).toContain('거래 성장률: 백분위 <b>50.0</b>');
    expect(html).toContain('가격 변동성 12.3%'); // the CV keeps its own name and no sign
    expect(html).toContain('거래 성장률 −2.5%');
    expect(html).toContain('2024-12 ~ 2026-11');
  });
});

describe('C6 GradeRadar component', () => {
  it('single: data-variant, guide lines with n, table cells with data-*', () => {
    const html = renderToStaticMarkup(<GradeRadar {...toGradeRadar(one(A), { variant: 'single', testId: 'r' })} />);
    expect(html).toContain('data-variant="single"');
    expect(html).toContain('data-testid="r"');
    expect(html).toContain('백분위 = 비교한 품목 12개 안의 위치. 점수나 순위가 아니에요');
    expect(html).toContain('가격 안정성 = 가격 변동성(CV)이 낮을수록 높음. 가격이 싸다는 뜻은 아니에요');
    expect(html.match(/data-axis="/g)).toHaveLength(3);
    expect(html).toContain('data-item="F01" data-slot="0" data-axis="bs02" data-status="available" data-percentile="25" data-value="12.25" data-marks=""');
    expect(html).toContain('fa-chart__canvas');
    expect(html).not.toContain('면적');
  });

  it('single N/A: the reason in the chart place, no badge, table row marked not drawable', () => {
    const html = renderToStaticMarkup(<GradeRadar {...toGradeRadar(one(C), { variant: 'single' })} />);
    expect(html).not.toContain('fa-chart__canvas');
    expect(html).toContain('class="fa-radar__na" role="note">입력 지표 N/A</p>');
    expect(html).not.toContain('fa-na-badge');
    expect(html).toContain('data-item="V01" data-drawable="false" data-na-reason="입력 지표 N/A"');
    expect(html).toContain('data-percentile=""');
  });

  it('display inputs_only (V4 b): still drawn with the guide lines, nothing hidden', () => {
    const b = { ...A, grade: null, score: null };
    const html = renderToStaticMarkup(<GradeRadar {...toGradeRadar(oneB(b), { variant: 'single', testId: 'r' })} />);
    expect(html).toContain('fa-chart__canvas');
    expect(html).toContain('백분위 = 비교한 품목 12개 안의 위치. 점수나 순위가 아니에요'); // DESIGN v0.7.14 §8.6 (fe #81)
    expect(html).not.toContain('data-hidden');
    expect(html).not.toContain('hidden=""');
    expect(html.match(/data-axis="/g)).toHaveLength(3);
  });

  it('compare: legend buttons in chip order; an item that cannot be drawn shows as grey `name · reason`', () => {
    const html = renderToStaticMarkup(
      <GradeRadar {...toGradeRadar(many([A, B, C]), { variant: 'compare', itemIds: ['F02', 'V01', 'F01'] })} />,
    );
    expect(html).toContain('data-variant="compare"');
    const keys = [...html.matchAll(/class="fa-radar__key"[^>]*>.*?<\/i>([^<]+)<\/button>/g)].map((m) => m[1]);
    expect(keys).toEqual(['품목나', '품목가']);
    expect(html).toContain('<li class="fa-radar__skip" data-item="V01">품목다 · 입력 지표 N/A</li>');
    expect(html).not.toContain('N/A</span>'); // no badge
    expect(html.match(/data-axis="/g)).toHaveLength(9);
  });

  it('guide without a cohort size', () => {
    expect(radarGuide(null)[0]).toBe('백분위 = 비교한 품목 안의 위치. 점수나 순위가 아니에요');
  });
});
