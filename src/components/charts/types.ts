// Chart props contract: docs/CHART_INTERFACE.md v0.1 §3 (shared types) and §4 (per-chart props).
// Keep in sync with the spec; field names follow API_SPEC v0.2 and DATA_SPEC §5·§7.

// ---- §3 Shared types ----

export type ItemId = string; // 'F01'–'F08', 'V01'–'V08' (DATA_SPEC §3)
export type Ym = string; // 'YYYY-MM'
export type ValueStatus = 'available' | 'na';
export type NaCode =
  | 'not_applicable'
  | 'missing_source'
  | 'insufficient_coverage'
  | 'incompatible_unit'
  | 'restricted'; // DATA_SPEC §7.2.3
export type EvidenceStatus = 'sufficient' | 'partial' | 'insufficient' | 'not_applicable'; // DATA_SPEC §7.3
export type SlotIndex = 0 | 1 | 2 | 3; // series color order = chip order (DESIGN §8.1)

export interface YmPeriod {
  from: Ym;
  to: Ym;
}

/** Caption under the chart: `source · period · as of` (DESIGN §7). Not drawn when absent. */
export interface ChartSourceMeta {
  source: string; // API meta.sources joined with ' · ' by the adapter
  period: YmPeriod;
  asOf: string; // API meta.as_of (YYYY-MM-DD)
  notes?: string[]; // API meta.notes as is (e.g. '시장 가격 ≠ 매입 원가')
}

/** One DQ01 row (`/evidence`, matching indicator_id). */
export interface EvidenceBadge {
  indicatorId: string; // 'bs01' | 'bs02' | 'mk01_yoy' ...
  status: EvidenceStatus;
  naCode: NaCode | null;
  naReason: string | null;
  coveragePct: number | null;
  note: string | null; // evidence_note
}

export interface Point {
  ym: Ym;
  value: number | null; // null = empty point/cell; never replaced by 0
  status: ValueStatus;
  naReason?: string | null;
  note?: string | null; // tooltip extra text when a value exists (e.g. C1 '거래 없음')
  /** C2 only: this one-month gap of the line holds another variety's real price (API `variety`), drawn dashed (§5). */
  filledFrom?: string;
}

export interface Series {
  itemId: ItemId;
  name: string; // item_name_ko (+ variety)
  slot: SlotIndex;
  points: Point[]; // ascending ym, every month of the period
}

/** Props shared by every chart. */
export interface BaseChartProps {
  meta: ChartSourceMeta;
  evidence?: EvidenceBadge; // single-item charts; comparison charts take it per series
  height?: number; // default 220 (not sparklines)
  ariaLabel: string;
  testId?: string; // BI04 reconciliation
}

// ---- §4 Per-chart props ----

/** C1 MonthlyVolumeLine: monthly wholesale volume. */
export interface MonthlyVolumeLineProps extends BaseChartProps {
  series: [Series]; // one item; value = tonnes (volume_kg / 1000)
  unitLabel: '톤';
  footnotes?: string[]; // §5 missing-month footnotes, computed by the adapter ('YYYY-MM~YYYY-MM 데이터 없음')
}

/** C2 MonthlyPriceLine: KAMIS monthly average wholesale price. */
export interface MonthlyPriceLineProps extends BaseChartProps {
  series: Series[]; // one per variety, same unit only
  unitLabel: string; // '원/' + row unit, e.g. '원/10kg'
  priceDays?: Record<Ym, number | null>; // tooltip '조사 n일'
  footnotes?: string[]; // §5, off-season-only gaps left out; prefixed with the variety when there are several
}

/** C2 page state when even all varieties together leave months empty (DESIGN §7 자료가 띄엄띄엄인 차트): no chart, one grey line. */
export interface SparsePriceNotice {
  coveredMonths: number; // months with a price in any variety
  totalMonths: number; // months in the chart period
  seasonLabel: string | null; // BS02 shipping season, BUSINESS_ANALYTICS §4.10 form ('12–5월'); null when not seasonal
  text: string; // the sentence the page shows instead of the chart (no badge)
}

/** C3 heatmap cell. */
export interface HeatmapCell {
  ym: Ym;
  month: number; // 1–12
  shippingMonth: boolean;
  status: ValueStatus;
  indexPct: number | null;
  naReason: string | null; // mart na_reason as is
}

export interface PriceIndexHeatmapRow {
  itemId: ItemId;
  name: string;
  slot: SlotIndex;
  cells: HeatmapCell[];
}

/** C3 PriceIndexHeatmap: monthly price index. */
export interface PriceIndexHeatmapProps extends BaseChartProps {
  rows: PriceIndexHeatmapRow[]; // 1–4 rows, 24 cells each, aligned by ym
  breaks?: [number, number, number, number]; // [70, 85, 115, 130] (fe #55); lower bound inclusive, no rounding
}

export type CompareMetric = 'growth_pct' | 'interest_growth_yoy_rel_pct' | 'cv_pct';

export interface CompareBarItem {
  itemId: ItemId;
  name: string;
  slot: SlotIndex;
  value: number | null;
  status: ValueStatus;
  naReason: string | null;
  period: YmPeriod;
  evidence?: EvidenceBadge;
}

/** C4 CompareBar: one indicator across candidates. */
export interface CompareBarProps extends Omit<BaseChartProps, 'evidence'> {
  metric: CompareMetric;
  unitLabel: '%';
  bars: CompareBarItem[]; // 2–4, chip order (never sorted by value)
  comparable: boolean; // false when candidates' periods differ
}

export type SeasonalityInterest =
  | { status: 'pending' } // MK02 API not connected yet: the interest row is not drawn
  | {
      status: 'available';
      onsetWeek: number; // ISO week (mart onset_week)
      onsetMonth: number; // 1–12, the month cell to fill
      weekLabel: string; // text in the cell, e.g. '셋째 주'
      onsetDate: string; // 'YYYY-MM-DD', tooltip
      basis: 'shopping' | 'search'; // tooltip '기준'
    }
  | { status: 'na'; naReason: string }; // 무·양파: whole row '해마다 시작하는 때가 달라요' (normal gap, no hatching)

export interface SeasonalityShipping {
  status: ValueStatus;
  seasonType: 'seasonal' | 'year_round' | null;
  months: number[]; // 1–12 from start to end; a season across the year end is [12, 1, 2, ...]
  naReason: string | null; // 고추: shown as '-' with the reason
}

/** C5 SeasonalityCalendar: interest start, shipping months and (calendar only) the last 12 months of the price index. */
export interface SeasonalityCalendarProps extends BaseChartProps {
  itemId: ItemId;
  name: string;
  variant: 'calendar' | 'band'; // calendar = Product Intelligence, band = sourcing report season band (one row of 12)
  interest: SeasonalityInterest;
  shipping: SeasonalityShipping;
  price: HeatmapCell[] | null; // calendar: 12 cells in month order 1–12 (last 12 months, not averaged); band: null
  breaks?: [number, number, number, number]; // price cells use the C3 colour steps
  /** band only: no legend, caption or API notes under the row. The report stacks one band per item and draws
   * `SeasonBandLegend` once under them (fe #64, 지혜인). Ignored for 'calendar'. */
  bare?: boolean;
  /** calendar only: 명절 표시 (12/30 혜인). 날짜만 놓고 해석은 붙이지 않아요(#89 BI01 정정). */
  holidays?: Array<{ month: number; label: string; date: string }>;
}

/** C6 GradeRadar axis = /grade components[].input_id. Order: from the top, clockwise (RADAR_AXES in adapters.ts). */
export type RadarAxisId = 'bs01' | 'bs02' | 'mk01_rel';

export type RadarMark = 'partial_evidence' | 'caution'; // /grade flags[].kind

export interface RadarAxisValue {
  axis: RadarAxisId;
  percentile: number | null; // API value as is (0–100, one decimal); never recomputed
  value: number | null; // original value (tooltip, table)
  unitLabel: string; // from units, made by the adapter
  status: ValueStatus;
  naReason: string | null;
  period: YmPeriod | null;
  comparedWith: YmPeriod | null;
  source: string | null;
  fetchedAt: string | null;
  evidenceStatus: EvidenceStatus | null;
  /** Flags of this axis only. Left out: mk01_rel caution, and mk01_rel partial_evidence from low search volume only (DESIGN §8.6). */
  marks: RadarMark[];
  /** Reasons of the kept marks, for the tooltip (API flags[].reason). */
  markReasons: string[];
}

export interface RadarSeries {
  itemId: ItemId;
  name: string; // item_name_ko
  slot: SlotIndex; // 4-1: 0; compare: chip order
  drawable: boolean; // true only when all three axes have a percentile
  naReason: string | null; // shown when drawable = false (API na_reason as is)
  axes: [RadarAxisValue, RadarAxisValue, RadarAxisValue]; // RADAR_AXES order
}

/** C6 GradeRadar: percentiles of the three sourcing-grade inputs (CHART_INTERFACE §4 C6, DESIGN §8.6). */
export interface GradeRadarProps extends Omit<BaseChartProps, 'evidence'> {
  variant: 'single' | 'compare';
  series: RadarSeries[]; // single: 1; compare: 2–4 in chip order (never sorted by value)
  cohortSize: number | null; // n in guide line ① = response cohort.cohort_size
  /** 12/31: 같은 값을 담은 표가 바로 아래 있으면 '표로 보기'를 빼요 (상품 인텔리전스 지표 표). */
  noTable?: boolean;
  /** 12/31: 안내 두 줄을 화면이 ⓘ 말풍선으로 따로 보여 주면 레이더 옆 두 줄을 빼요. */
  noGuide?: boolean;
  /** 12/31: 같은 값이 바로 아래 표에 있으면 마우스를 올려도 정보 상자를 띄우지 않아요 (상품 인텔리전스). */
  noTooltip?: boolean;
  /** 12/31: 고른 축 (축 이름을 민트 굵게). onAxis가 있으면 축 이름을 누를 수 있어요. */
  selectedAxis?: RadarAxisId | null | undefined;
  onAxis?: ((axis: RadarAxisId) => void) | undefined;
  /** 12/31: 레이더 그림 바로 아래(출처 줄 위)에 넣을 것 (후보 비교 지표 탭). */
  below?: import('react').ReactNode;
}
