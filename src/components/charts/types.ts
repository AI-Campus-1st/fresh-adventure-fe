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
}

/** C6 GradeRadar axis: one SG01 input of one item, as the grade API returns it (fe #72). */
export type GradeRadarInputId = 'bs01' | 'bs02' | 'mk01_rel';

export interface GradeRadarAxis {
  inputId: GradeRadarInputId;
  label: string; // axis name (RADAR_AXIS_LABEL)
  score: number | null; // `components[].percentile` as is: 0–100, higher = more preferred (BS02 already inverted)
  value: number | null; // `components[].value` as is (growth %, CV %, relative interest %)
  period: YmPeriod | null;
  evidence: EvidenceStatus | null;
  flag: 'partial_evidence' | 'caution' | null; // `flags` of this input; partial evidence wins
}

export interface GradeRadarSeries {
  itemId: ItemId;
  name: string;
  slot: SlotIndex; // chip order, like C4
  status: ValueStatus; // 'na': not drawn, the reason is shown instead
  naReason: string | null;
  axes: GradeRadarAxis[]; // always bs01, bs02, mk01_rel in this order
}

/**
 * C6 GradeRadar: the three SG01 input percentiles of 1–4 items (fe #72). Uses no grade and no score, so it works
 * while grades are withheld (main #159 §6). No filled area: the polygon's area is not a score.
 */
export interface GradeRadarProps extends Omit<BaseChartProps, 'evidence'> {
  series: GradeRadarSeries[];
  cohortSize: number; // `cohort.cohort_size`: percentiles are positions among these items
  footnotes: string[]; // reading notes under the chart (RADAR_NOTES)
}
