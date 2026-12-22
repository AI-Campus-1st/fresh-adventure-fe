// ECharts options for the drawn charts C1, C2 (lines), C4 (bars) and C6 (radar). Pure functions over the props, so they are unit
// tested without a browser. The look comes from the theme (theme.ts, DESIGN §8); only per-series values are set here.
// C3 and C5 are HTML tables (PriceIndexHeatmap.tsx, SeasonalityCalendar.tsx): one cell per month needs its own
// screen-reader text and data-* attributes (DESIGN §8.4 접근성, CHART_INTERFACE §6).

import type { BarSeriesOption, LineSeriesOption, RadarSeriesOption } from 'echarts/charts';
import type {
  GridComponentOption,
  LegendComponentOption,
  RadarComponentOption,
  TooltipComponentOption,
} from 'echarts/components';
import type { ComposeOption } from 'echarts/core';

import { COMPARE_METRIC_LABEL, isRadarDrawn, NO_DATA_LABEL, RADAR_AXIS_ORDER, RADAR_AXIS_LABEL } from './adapters';
import { evidenceView, formatValue, withSign } from './display';
import { CHART, PALETTE } from './theme';
import type {
  CompareBarItem,
  CompareBarProps,
  GradeRadarAxis,
  GradeRadarProps,
  MonthlyPriceLineProps,
  MonthlyVolumeLineProps,
  Series,
} from './types';

export type ChartOption = ComposeOption<
  | LineSeriesOption
  | BarSeriesOption
  | RadarSeriesOption
  | GridComponentOption
  | LegendComponentOption
  | RadarComponentOption
  | TooltipComponentOption
>;

/** Text from the API goes into tooltip HTML, so escape it. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const dot = (color: string) =>
  `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px"></span>`;

const AXIS_NF = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 });
function axisNumber(v: number): string {
  return withSign(v, AXIS_NF.format(Math.abs(v)));
}

// ---- C1, C2: monthly lines ----

export interface LineInput {
  series: Series[];
  unitLabel: string;
  /** Extra tooltip text for one point (e.g. '조사 12일'); the point's own note is always added. */
  extra?: (series: Series, index: number) => string | null;
}

/**
 * A value with no value on either side has no line segment to draw, so it gets a marker (otherwise it would not show
 * at all). Every other point is drawn as part of its line only.
 */
export function lineData(s: Series): Array<{ value: number | null; symbol: 'circle' | 'none' }> {
  const isNull = (i: number) => s.points[i]?.value == null; // also true outside the array
  return s.points.map((p, i) => ({
    value: p.filledFrom ? null : p.value, // a filled month is drawn by the dashed overlay only (fillOverlayData)
    symbol: p.value !== null && !p.filledFrom && isNull(i - 1) && isNull(i + 1) ? 'circle' : 'none',
  }));
}

/**
 * C2 months filled with another variety's price (DESIGN §7, fe #38): the solid line breaks there, and this dashed
 * overlay joins the month before, the filled month and the month after. null everywhere else; null when nothing is filled.
 */
export function fillOverlayData(s: Series): Array<number | null> | null {
  if (!s.points.some((p) => p.filledFrom)) return null;
  const keep = new Set<number>();
  s.points.forEach((p, i) => {
    if (p.filledFrom) [i - 1, i, i + 1].forEach((j) => keep.add(j));
  });
  return s.points.map((p, i) => (keep.has(i) ? p.value : null));
}

function lineOption({ series, unitLabel, extra }: LineInput): ChartOption {
  const yms = series[0]?.points.map((p) => p.ym) ?? [];
  const legend = series.length >= 2; // §8.1: a legend whenever there are two or more series

  const tooltipFormatter = (raw: unknown): string => {
    const params = (Array.isArray(raw) ? raw : [raw]) as Array<{ dataIndex: number }>;
    const index = params[0]?.dataIndex ?? 0;
    const lines = [`<b>${escapeHtml(yms[index] ?? '')}</b>`];
    for (const s of series) {
      const p = s.points[index];
      if (!p) continue;
      const value =
        p.value === null
          ? `<i>${NO_DATA_LABEL}</i>${p.naReason ? ` (${escapeHtml(p.naReason)})` : ''}`
          : formatValue(p.value, unitLabel);
      const notes = [p.note ?? null, extra?.(s, index) ?? null].filter((n): n is string => Boolean(n));
      const label = legend ? `${escapeHtml(s.name)} ` : '';
      lines.push(`${dot(PALETTE[s.slot])}${label}${value}${notes.length ? ` · ${notes.map(escapeHtml).join(' · ')}` : ''}`);
    }
    return lines.join('<br/>');
  };

  return {
    grid: { left: 64, right: 20, top: legend ? 56 : 28, bottom: 28 }, // legend row above the unit name
    legend: legend ? { show: true, top: 0, left: 0, data: series.map((s) => s.name) } : { show: false },
    tooltip: { trigger: 'axis', axisPointer: { type: 'line' }, formatter: tooltipFormatter },
    xAxis: { type: 'category', data: yms, boundaryGap: false },
    yAxis: { type: 'value', name: unitLabel, axisLabel: { formatter: (v: number) => axisNumber(v) } },
    series: series.flatMap((s) => {
      const line = {
        type: 'line' as const,
        name: s.name,
        data: lineData(s), // null stays null: an empty point and a break in the line, never 0
        connectNulls: false,
        showSymbol: true, // only isolated points carry a marker (lineData); the others have symbol 'none'
        symbolSize: CHART.hoverRadius * 2,
        lineStyle: { width: CHART.lineWidth, color: PALETTE[s.slot] },
        itemStyle: { color: PALETTE[s.slot], borderColor: '#ffffff', borderWidth: 2 },
        emphasis: { focus: 'none' as const },
      };
      const fill = fillOverlayData(s);
      if (!fill) return [line];
      // Same colour, dashed, no legend entry (not in legend.data) and no tooltip of its own (the formatter reads `series`).
      const overlay = {
        type: 'line' as const,
        name: `${s.name} (다른 품종 가격)`,
        data: fill,
        connectNulls: false,
        showSymbol: false,
        lineStyle: { width: CHART.lineWidth, color: PALETTE[s.slot], type: 'dashed' as const },
        itemStyle: { color: PALETTE[s.slot] },
        emphasis: { focus: 'none' as const },
      };
      return [line, overlay];
    }),
  };
}

/** C1: one line in tonnes; a month without trades is a real 0 with the note '거래 없음' (from the adapter). */
export function volumeLineOption(props: MonthlyVolumeLineProps): ChartOption {
  return lineOption({ series: props.series, unitLabel: props.unitLabel });
}

/** C2 '조사 n일' from priceDays (one variety only; with several, the adapter put it in each point's note). */
export function priceDaysExtra(priceDays: MonthlyPriceLineProps['priceDays']): LineInput['extra'] {
  if (!priceDays) return undefined;
  return (s, i) => {
    const p = s.points[i];
    const days = p ? priceDays[p.ym] : undefined;
    return p && p.value !== null && typeof days === 'number' ? `조사 ${days}일` : null;
  };
}

/** C2: one line per variety. */
export function priceLineOption(props: MonthlyPriceLineProps): ChartOption {
  return lineOption({ series: props.series, unitLabel: props.unitLabel, extra: priceDaysExtra(props.priceDays) });
}

// ---- C4: comparison bars ----

/** What a bar slot shows instead of a bar (§5, DESIGN §7), or null when the bar is drawn. */
export function barSlotText(bar: CompareBarItem): { badge: 'N/A' | null; text: string } | null {
  const view = evidenceView(bar.evidence);
  if (view.kind === 'insufficient') return { badge: 'N/A', text: view.reason };
  if (view.kind === 'not_applicable') return { badge: null, text: `해당 없음${view.reason ? ` · ${view.reason}` : ''}` };
  if (bar.status === 'na' || bar.value === null) {
    return { badge: null, text: `${NO_DATA_LABEL}${bar.naReason ? ` · ${bar.naReason}` : ''}` };
  }
  return null;
}

/** Growth and interest are changes (signed); volatility is a level. */
export function isSignedMetric(metric: CompareBarProps['metric']): boolean {
  return metric !== 'cv_pct';
}

function niceStep(raw: number): number {
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
}

/**
 * Value axis for C4: always includes 0, with room past the longest bar for its value text (a negative bar's text sits
 * left of it and would otherwise run into the item names). When a slot shows text instead of a bar, that text runs
 * right from 0, so the right side keeps at least a third of the width. Bounds are multiples of the tick step.
 */
export function barExtent(values: number[], hasSlotText: boolean): { min: number; max: number; interval: number } {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const pad = (hi - lo || 10) * 0.25;
  const min = lo < 0 ? lo - pad : 0;
  let max = hi > 0 ? hi + pad : 0;
  if (hasSlotText) max = Math.max(max, -min / 2, min === 0 ? 10 : 0);
  if (max === min) max = 10; // nothing drawn at all
  const interval = niceStep((max - min) / 4);
  return { min: Math.floor(min / interval) * interval, max: Math.ceil(max / interval) * interval, interval };
}

export function compareBarOption(props: CompareBarProps): ChartOption {
  const { bars, metric, unitLabel } = props;
  const signed = isSignedMetric(metric);

  const data = bars.map((bar) => {
    const slot = barSlotText(bar);
    if (slot) {
      // No bar (never a 0-length bar standing for a value): an invisible 0 carries the text at the bar's place.
      return {
        value: 0,
        itemStyle: { color: 'transparent' },
        label: {
          show: true,
          position: 'right' as const,
          formatter: slot.badge ? `{badge|${slot.badge}} {reason|${slot.text}}` : `{reason|${slot.text}}`,
          rich: {
            badge: {
              color: '#475569',
              backgroundColor: '#f1f5f9',
              borderColor: '#cbd5e1',
              borderWidth: 1,
              borderType: 'dashed' as const,
              borderRadius: 999,
              padding: [2, 6],
              fontSize: 11,
            },
            reason: { color: CHART.text3, fontStyle: 'italic' as const, fontSize: 12 },
          },
        },
      };
    }
    const value = bar.value!;
    return {
      value,
      itemStyle: { color: PALETTE[bar.slot], borderRadius: value >= 0 ? [0, 4, 4, 0] : [4, 0, 0, 4] },
      label: {
        show: true, // §8.1: value text at the bar end (the yellow series needs it to be read)
        position: value >= 0 ? ('right' as const) : ('left' as const),
        formatter: formatValue(value, unitLabel, signed),
        color: CHART.text,
        fontSize: 12,
      },
    };
  });

  const tooltipFormatter = (raw: unknown): string => {
    const { dataIndex } = raw as { dataIndex: number };
    const bar = bars[dataIndex];
    if (!bar) return '';
    const slot = barSlotText(bar);
    const value = slot ? `<i>${escapeHtml(slot.badge ? `N/A · ${slot.text}` : slot.text)}</i>` : formatValue(bar.value!, unitLabel, signed);
    const view = evidenceView(bar.evidence);
    const partial = view.kind === 'partial' ? `<br/>${escapeHtml(view.text)}` : '';
    return (
      `${dot(PALETTE[bar.slot])}<b>${escapeHtml(bar.name)}</b><br/>` +
      `${escapeHtml(COMPARE_METRIC_LABEL[metric])} ${value}<br/>` +
      `${escapeHtml(`${bar.period.from} ~ ${bar.period.to}`)}${partial}`
    );
  };

  const extent = barExtent(
    bars.filter((b) => !barSlotText(b)).map((b) => b.value!),
    bars.some((b) => barSlotText(b) !== null),
  );

  return {
    grid: { left: 72, right: 24, top: 8, bottom: 24 },
    tooltip: { trigger: 'item', formatter: tooltipFormatter },
    legend: { show: false }, // the category axis names each bar; colours follow the chips
    xAxis: { type: 'value', ...extent, axisLabel: { formatter: (v: number) => `${axisNumber(v)}%` } },
    yAxis: {
      type: 'category',
      inverse: true, // first chip at the top: bars keep chip order, never sorted by value (BI02)
      data: bars.map((b) => b.name),
      axisLine: { show: true, onZero: true, lineStyle: { color: CHART.zeroLine } }, // §8.3 zero baseline
      axisLabel: { color: CHART.text, fontSize: 12 },
    },
    series: [{ type: 'bar', name: COMPARE_METRIC_LABEL[metric], data, barMaxWidth: 18 }],
  };
}

// ---- C6 GradeRadar ----

/** Raw value text for the tooltip and table: growth and relative interest signed, CV as a level (like 4-1). */
export function radarValueText(axis: GradeRadarAxis): string {
  if (axis.value === null) return '-';
  return axis.inputId === 'bs02' ? `변동계수 ${formatValue(axis.value, '%')}` : formatValue(axis.value, '%', true);
}

const SCORE_NF = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const radarScoreText = (score: number | null): string => (score === null ? '-' : SCORE_NF.format(score));

/**
 * Fixed 0–100 axes in RADAR_AXIS_ORDER, one outline per drawn item in its chip colour. No area fill and no split
 * areas: the polygon's area depends on the axis order and is not a score (fe #72 rule 4). N/A items are not drawn.
 */
export function gradeRadarOption(props: GradeRadarProps): ChartOption {
  const drawn = props.series.filter(isRadarDrawn);
  const scoreOf = (axes: GradeRadarAxis[], id: string) => axes.find((a) => a.inputId === id)?.score ?? 0;

  const tooltipFormatter = (raw: unknown): string => {
    const { dataIndex } = raw as { dataIndex: number };
    const s = drawn[dataIndex];
    if (!s) return '';
    const rows = RADAR_AXIS_ORDER.map((id) => {
      const a = s.axes.find((x) => x.inputId === id)!;
      return `${escapeHtml(a.label)} ${radarScoreText(a.score)} · ${escapeHtml(radarValueText(a))}`;
    });
    return `${dot(PALETTE[s.slot])}<b>${escapeHtml(s.name)}</b><br/>${rows.join('<br/>')}`;
  };

  return {
    tooltip: { trigger: 'item', formatter: tooltipFormatter },
    legend: { show: false }, // the page's chips and the table name the items
    radar: {
      indicator: RADAR_AXIS_ORDER.map((id) => ({ name: RADAR_AXIS_LABEL[id], min: 0, max: 100 })),
      shape: 'polygon',
      splitNumber: 4,
      radius: '68%',
      axisName: { color: CHART.text, fontSize: 12 },
      axisLine: { lineStyle: { color: CHART.grid } },
      splitLine: { lineStyle: { color: CHART.grid } },
      splitArea: { show: false },
    },
    series: [
      {
        type: 'radar',
        symbol: 'circle',
        symbolSize: CHART.hoverRadius * 2,
        data: drawn.map((s) => ({
          name: s.name,
          value: RADAR_AXIS_ORDER.map((id) => scoreOf(s.axes, id)),
          lineStyle: { color: PALETTE[s.slot], width: CHART.lineWidth },
          itemStyle: { color: PALETTE[s.slot] },
        })),
      },
    ],
  };
}
