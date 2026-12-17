// Display helpers and theme values (DESIGN §7, §8.4, §16.3; CHART_INTERFACE §5).

import { describe, expect, it } from 'vitest';

import { DEFAULT_HEATMAP_BREAKS } from '../../../src/components/charts/adapters';
import { captionText, evidenceView, formatIndex, formatValue, monthHeader } from '../../../src/components/charts/display';
import { HEATMAP_COLORS, PALETTE, heatStep, heatStepLabels } from '../../../src/components/charts/theme';
import type { EvidenceBadge } from '../../../src/components/charts/types';

describe('heatStep (lower bound inclusive, no rounding)', () => {
  it.each([
    [57.6, 0],
    [69.9, 0],
    [70, 1],
    [84.9, 1],
    [85, 2],
    [100, 2],
    [114.9, 2],
    [115, 3],
    [129.9, 3],
    [130, 4],
    [189.2, 4],
  ])('%s -> step %s', (value, step) => {
    expect(heatStep(value, DEFAULT_HEATMAP_BREAKS)).toBe(step);
  });

  it('legend labels follow the breaks', () => {
    expect(heatStepLabels(DEFAULT_HEATMAP_BREAKS)).toEqual([
      '평년보다 30% 넘게 쌈',
      '15–30% 쌈',
      '평년과 비슷 (±15% 이내)',
      '15–30% 비쌈',
      '평년보다 30% 이상 비쌈',
    ]);
  });

  it('DESIGN v0.6 colours: 4 series, 5 heat steps', () => {
    expect(PALETTE).toEqual(['#4a8c42', '#3f8fd0', '#d0638c', '#dcab3c']);
    expect(HEATMAP_COLORS).toEqual(['#2f6fd0', '#98c2f0', '#ebe8e5', '#f4a9c0', '#c93a6e']);
  });
});

describe('formatValue', () => {
  it('tonnes keep one decimal with separators', () => {
    expect(formatValue(1234.567, '톤')).toBe('1,234.6톤');
    expect(formatValue(0, '톤')).toBe('0톤');
  });

  it('prices have no decimals and keep the KAMIS unit, written right after the number', () => {
    expect(formatValue(73645, '원/10kg')).toBe('73,645원/10kg');
    expect(formatValue(15920, '원/kg')).toBe('15,920원/kg');
    expect(formatValue(500, '원')).toBe('500원');
  });

  it('negative numbers use the minus sign − for every unit, never a hyphen', () => {
    expect(formatValue(-1500, '원/kg')).toBe('−1,500원/kg');
    expect(formatValue(-2.5, '톤')).toBe('−2.5톤');
    expect(formatValue(-3.05, '%')).toBe('−3.1%');
  });

  it('percent: one decimal; sign only for a change', () => {
    expect(formatValue(12.34, '%', true)).toBe('+12.3%');
    expect(formatValue(-3.05, '%', true)).toBe('−3.1%');
    expect(formatValue(12.3, '%')).toBe('12.3%');
    expect(formatValue(0, '%', true)).toBe('0.0%');
  });

  it('index has one decimal, no unit', () => {
    expect(formatIndex(102.7)).toBe('102.7');
  });
});

describe('captionText', () => {
  const period = { from: '2024-12', to: '2026-11' };
  it('source · period · as of', () => {
    expect(captionText({ source: 'KAMIS', period, asOf: '2026-12-02' })).toBe('KAMIS · 2024-12 ~ 2026-11 · 기준일 2026-12-02');
  });
  it('leaves out the as-of date when the API had none', () => {
    expect(captionText({ source: 'KAMIS', period, asOf: '' })).toBe('KAMIS · 2024-12 ~ 2026-11');
  });
});

describe('evidenceView (§5)', () => {
  const badge = (status: EvidenceBadge['status'], extra: Partial<EvidenceBadge> = {}): EvidenceBadge => ({
    indicatorId: 'bs02',
    status,
    naCode: null,
    naReason: null,
    coveragePct: 100,
    note: null,
    ...extra,
  });

  it('no evidence or sufficient: draw', () => {
    expect(evidenceView(undefined)).toEqual({ kind: 'chart' });
    expect(evidenceView(badge('sufficient'))).toEqual({ kind: 'chart' });
  });
  it('partial: draw, caption ends with 근거 일부 · note', () => {
    expect(evidenceView(badge('partial', { note: '관측 18/24개월' }))).toEqual({ kind: 'partial', text: '근거 일부 · 관측 18/24개월' });
  });
  it('insufficient: N/A with the reason', () => {
    expect(evidenceView(badge('insufficient', { naReason: '거래 기간 부족' }))).toEqual({ kind: 'insufficient', reason: '거래 기간 부족' });
  });
  it('not_applicable: 해당 없음, not a warning', () => {
    expect(evidenceView(badge('not_applicable', { naReason: '예년 시작 주가 일정하지 않음' }))).toEqual({
      kind: 'not_applicable',
      reason: '예년 시작 주가 일정하지 않음',
    });
  });
});

describe('monthHeader', () => {
  it('YY.M in the first column and where the year changes', () => {
    expect(monthHeader('2024-12', null)).toBe('24.12');
    expect(monthHeader('2025-01', '2024-12')).toBe('25.1');
    expect(monthHeader('2025-02', '2025-01')).toBe('2');
  });
});
