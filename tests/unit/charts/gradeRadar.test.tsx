// C6 GradeRadar (fe #72): adapter, ECharts option and HTML. Fake values only: item-level grades and percentiles are
// not published in tests (ANALYTICS §2.8).
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { GradeRadar } from '../../../src/components/charts/GradeRadar';
import { isRadarDrawn, RADAR_AXIS_ORDER, radarNotes, toGradeRadar } from '../../../src/components/charts/adapters';
import type { GradeRadarInput } from '../../../src/components/charts/adapters';
import { gradeRadarOption, radarValueText } from '../../../src/components/charts/options';
import type { ApiMeta } from '../../../src/components/charts/apiTypes';
import type { ItemGrade } from '../../../src/services/api/gradeTypes';

type Comp = ItemGrade['components'][number];

const comp = (input_id: Comp['input_id'], percentile: number | null, value: number | null, over: Partial<Comp> = {}): Comp => ({
  input_id,
  field: 'f',
  value,
  status: value === null ? 'na' : 'available',
  na_reason: null,
  percentile,
  direction: input_id === 'bs02' ? 'lower_is_preferred' : 'higher_is_preferred',
  period: input_id === 'bs02' ? { from: '2024-12', to: '2026-11' } : { from: '2025-11', to: '2026-10' },
  compared_with: null,
  evidence_status: 'sufficient',
  source: '출처',
  fetched_at: null,
  ...over,
});

const item = (id: string, scores: [number, number, number], over: Partial<ItemGrade> = {}): ItemGrade & GradeRadarInput => ({
  item_id: id,
  item_name_ko: `가짜${id}`,
  status: 'available',
  na_codes: [],
  na_reason: null,
  grade: 'B',
  score: 50,
  // mk01_rel listed first on purpose: the adapter orders axes itself
  components: [comp('mk01_rel', scores[2], -3.5), comp('bs01', scores[0], 4.2), comp('bs02', scores[1], 12.5)],
  flags: [],
  cohort: {
    method_version: 'sg01-v0.1',
    status: 'graded',
    cohort_size: 15,
    min_cohort: 5,
    cut_method: 'quantile',
    levels: ['S', 'A', 'B', 'C', 'D'],
    constant_inputs: [],
    inputs: [],
  },
  units: {},
  ...over,
});

const meta: ApiMeta = { as_of: '2026-12-07', sources: ['출처'], notes: ['명세 승인 전 · 경계 미확정'] };
const na = item('X9', [0, 0, 0], {
  status: 'na',
  na_reason: '거래 성장률 값이 없어요',
  components: [comp('bs01', null, null), comp('bs02', null, 3), comp('mk01_rel', null, 1)],
});

describe('C6 toGradeRadar', () => {
  it('passes percentiles and values through in fixed axis order, chip slots, and a spanning caption period', () => {
    const p = toGradeRadar([item('X1', [25, 62.5, 100]), item('X2', [80, 10, 40])], meta, 15, { testId: 'c6' });
    expect(p.series.map((s) => s.slot)).toEqual([0, 1]);
    expect(p.series[0]!.axes.map((a) => a.inputId)).toEqual([...RADAR_AXIS_ORDER]);
    expect(p.series[0]!.axes.map((a) => a.score)).toEqual([25, 62.5, 100]);
    expect(p.series[0]!.axes.map((a) => a.value)).toEqual([4.2, 12.5, -3.5]);
    expect(p.meta.period).toEqual({ from: '2024-12', to: '2026-11' });
    expect(p.meta.notes).toEqual(['명세 승인 전 · 경계 미확정']);
    expect(p.footnotes).toEqual(radarNotes(15));
    expect(p.testId).toBe('c6');
  });

  it('does not depend on grade or score', () => {
    const a = toGradeRadar([item('X1', [25, 62.5, 100])], meta, 15);
    const b = toGradeRadar([item('X1', [25, 62.5, 100], { grade: null, score: null })], meta, 15);
    const c = toGradeRadar([item('X1', [25, 62.5, 100], { grade: 'S', score: 99 })], meta, 15);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });

  it('maps flags per input, partial evidence first', () => {
    const p = toGradeRadar(
      [
        item('X1', [25, 62.5, 100], {
          flags: [
            { input_id: 'mk01_rel', kind: 'caution', reason: null },
            { input_id: 'mk01_rel', kind: 'partial_evidence', reason: 'r' },
            { input_id: 'bs02', kind: 'caution', reason: null },
          ],
        }),
      ],
      meta,
      15,
    );
    expect(p.series[0]!.axes.map((a) => a.flag)).toEqual([null, 'caution', 'partial_evidence']);
  });

  it('keeps N/A items undrawn with their reason, and rejects more than four items', () => {
    const p = toGradeRadar([item('X1', [25, 62.5, 100]), na], meta, 15);
    expect(p.series.map(isRadarDrawn)).toEqual([true, false]);
    expect(p.series[1]!.naReason).toBe('거래 성장률 값이 없어요');
    const missingScore = toGradeRadar([item('X3', [25, 62.5, 100], { components: [comp('bs01', 25, 1), comp('bs02', null, 2), comp('mk01_rel', 3, 1)] })], meta, 15);
    expect(isRadarDrawn(missingScore.series[0]!)).toBe(false);
    expect(() => toGradeRadar([], meta, 15)).toThrow();
    expect(() => toGradeRadar(['1', '2', '3', '4', '5'].map((i) => item(i, [1, 2, 3])), meta, 15)).toThrow();
  });
});

describe('C6 gradeRadarOption', () => {
  it('draws fixed 0–100 axes, only drawable items, and no filled area', () => {
    const o = gradeRadarOption(toGradeRadar([item('X1', [25, 62.5, 100]), na, item('X2', [80, 10, 40])], meta, 15));
    const radar = o.radar as { indicator: { name: string; min: number; max: number }[]; splitArea: { show: boolean } };
    expect(radar.indicator.map((i) => [i.min, i.max])).toEqual([[0, 100], [0, 100], [0, 100]]);
    expect(radar.indicator.map((i) => i.name)).toEqual(['거래 성장률', '가격 안정성', '지속 관심 (3개월)']);
    expect(radar.splitArea.show).toBe(false);
    const data = (o.series as { data: { name: string; value: number[]; areaStyle?: unknown }[] }[])[0]!.data;
    expect(data.map((d) => d.name)).toEqual(['가짜X1', '가짜X2']);
    expect(data[0]!.value).toEqual([25, 62.5, 100]);
    expect(data.every((d) => d.areaStyle === undefined)).toBe(true);
    expect(JSON.stringify(o)).not.toMatch(/area"?\s*:\s*\{[^}]*opacity/);
  });

  it('formats raw values: signed growth and interest, CV as a level', () => {
    const [b1, b2, m1] = toGradeRadar([item('X1', [25, 62.5, 100])], meta, 15).series[0]!.axes;
    expect(radarValueText(b1!)).toBe('+4.2%');
    expect(radarValueText(b2!)).toBe('변동계수 12.5%');
    expect(radarValueText(m1!)).toBe('−3.5%');
  });
});

describe('C6 GradeRadar HTML', () => {
  it('renders notes, a table with data-* values, and N/A items with their reason; never a grade or score', () => {
    const h = renderToStaticMarkup(<GradeRadar {...toGradeRadar([item('X1', [25, 62.5, 100]), na], meta, 15, { testId: 'c6' })} />);
    expect(h).toContain('data-testid="c6"');
    expect(h).toContain('data-drawn="1"');
    expect(h).toContain('data-missing="1"');
    expect(h).toContain('data-item="X1" data-input="bs01" data-score="25" data-value="4.2"');
    expect(h).toContain('거래 성장률 값이 없어요');
    expect(h).toContain('모양의 넓이는 점수가 아니에요.');
    expect(h).toContain('명세 승인 전 · 경계 미확정');
    expect(h).not.toMatch(/grade-[SABCD]/);
    expect(h).not.toContain('종합');
  });

  it('replaces the drawing when no item can be drawn', () => {
    const h = renderToStaticMarkup(<GradeRadar {...toGradeRadar([na], meta, 15)} />);
    expect(h).toContain('레이더를 그릴 수 있는 품목이 없어요');
    expect(h).not.toContain('표로 보기');
  });
});
