// Chart look (DESIGN v0.6 §8): series colours, chart elements, heatmap steps, seasonality colours, ECharts theme.
// Values are copied from DESIGN; the matching CSS custom properties are in charts.css. No colour is invented here.

/** §8.1 series colours (mole gem colours), fixed order = chip order. Never assigned by rank.
 * 12/31 혜인: 키 색(민트·하늘)에 맞춰 민트·파랑·주황·보라로 (분홍 뺌). validate_palette light 전 항목 통과. 팀 공유 필요(DESIGN §8.1). */
export const PALETTE = ['#0ca678', '#4c8df6', '#f76707', '#a66cf2'] as const;
/** §8.1 column tints in the same order (comparison table). */
export const PALETTE_SOFT = ['#d3f5ea', '#dde9fe', '#ffe5d3', '#efe4fd'] as const;

/** §8.2 chart elements and §2.1 text colours. */
export const CHART = {
  grid: '#eef2f6',
  zeroLine: '#94a3b8',
  axisText: '#64748b',
  axisStrong: '#334155',
  crosshair: '#94a3b8',
  tooltipBg: '#0f172a',
  tooltipText: '#ffffff',
  text: '#1f2a24',
  text2: '#475569',
  text3: '#5b6573',
  lineWidth: 2.75,
  hoverRadius: 4,
} as const;

/** §8.4 heatmap steps, low to high: 70 미만 · 70–85 · 85–115 · 115–130 · 130 이상 (fe #55; blue = cheaper, pink = dearer). */
export const HEATMAP_COLORS = ['#2f6fd0', '#98c2f0', '#ebe8e5', '#f4a9c0', '#c93a6e'] as const;

/** §8.5 seasonality: interest start = mole brown (white text 10:1), shipping = helmet lime. */
export const SEASON = {
  onset: '#48413f',
  onsetText: '#ffffff',
  shipping: '#d3f5ea', // calendar row — 12/31 혜인: 라임 → 키 색 민트 (PALETTE_SOFT[0])
  shippingBand: '#3cc9a3', // report season band — 12/31 혜인: 라임 → 밝은 민트
} as const;

/** §3 font stack: Pretendard, the app font (DESIGN v0.7, tokens.css `--font`; 민지 12/11). */
export const FONT_FAMILY = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, -apple-system, "Segoe UI", sans-serif';

export const THEME_NAME = 'fresh-adventure';

/** §8 rules as an ECharts theme (registered once in EChart.tsx). */
export const ECHARTS_THEME = {
  color: [...PALETTE],
  backgroundColor: 'transparent',
  textStyle: { fontFamily: FONT_FAMILY, color: CHART.text, fontSize: 12 },
  animation: false, // §4.4: no motion in charts
  categoryAxis: {
    axisLine: { show: true, lineStyle: { color: CHART.grid } },
    axisTick: { show: false },
    axisLabel: { color: CHART.axisText, fontSize: 11 },
    splitLine: { show: false },
  },
  valueAxis: {
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: CHART.axisText, fontSize: 11 },
    nameTextStyle: { color: CHART.axisText, fontSize: 11 },
    splitLine: { show: true, lineStyle: { color: CHART.grid } },
  },
  line: {
    lineStyle: { width: CHART.lineWidth },
    symbol: 'circle',
    symbolSize: CHART.hoverRadius * 2,
    showSymbol: false,
    connectNulls: false, // §7: break the line at a gap, never join across it
  },
  legend: { textStyle: { color: CHART.text2, fontSize: 12 }, itemWidth: 14, itemHeight: 8 },
  tooltip: {
    backgroundColor: CHART.tooltipBg,
    borderWidth: 0,
    textStyle: { color: CHART.tooltipText, fontSize: 12 },
    extraCssText: 'max-width:260px;white-space:normal;border-radius:12px;font-variant-numeric:tabular-nums;',
    axisPointer: { lineStyle: { color: CHART.crosshair, width: 1, type: [3, 3] } },
  },
} as const;

/**
 * Heatmap step 0–4 for an index value (§8.4, DESIGN §16.3): lower bound inclusive, value used as is (no rounding).
 * e.g. breaks [70, 85, 115, 130]: 69.9 -> 0, 70 -> 1, 85 -> 2, 115 -> 3, 130 -> 4.
 */
export function heatStep(indexPct: number, breaks: readonly [number, number, number, number]): 0 | 1 | 2 | 3 | 4 {
  return breaks.filter((b) => indexPct >= b).length as 0 | 1 | 2 | 3 | 4;
}

/**
 * Legend labels for the five steps, read as distance from 평년 (index 100 = 같은 달 평년, BUSINESS_ANALYTICS §4.1).
 * Default breaks 70·85·115·130 (fe #55 A안: a team display choice, ±15% counts as 평년과 비슷) give
 * '평년보다 30% 넘게 쌈', '15–30% 쌈', '평년과 비슷 (±15% 이내)', '15–30% 비쌈', '평년보다 30% 이상 비쌈'.
 * Only the fixed breaks are turned into words here; no data value is computed (fe #55).
 */
export function heatStepLabels(breaks: readonly [number, number, number, number]): [string, string, string, string, string] {
  const [a, b, c, d] = breaks;
  const off = (v: number) => Math.abs(v - 100);
  const middle =
    b < 100 && c > 100 && off(b) === off(c) ? `평년과 비슷 (±${off(b)}% 이내)` : `평년 대비 ${b - 100}~${c - 100}%`;
  return [
    `평년보다 ${off(a)}% 넘게 쌈`,
    `${off(b)}–${off(a)}% 쌈`,
    middle,
    `${off(c)}–${off(d)}% 비쌈`,
    `평년보다 ${off(d)}% 이상 비쌈`,
  ];
}
