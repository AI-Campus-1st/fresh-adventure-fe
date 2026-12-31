// API response -> chart props (CHART_INTERFACE v0.1 §1, §4, §5; C1–C6). Pure functions: no React, no fetch.
// The only value change is the display unit (kg -> tonnes, C1); everything else is passed through from the marts.
// Worked examples with mart values: adapters.examples.md.

import type {
  ApiMeta,
  ApiUnits,
  EvidenceResponse,
  EvidenceRow,
  GradeComponentApi,
  GradesResponse,
  InterestResponse,
  ItemGradeApi,
  ItemGradeResponse,
  ItemApi,
  MarketMonthlyResponse,
  MarketResponse,
  OnsetInput,
  PriceIndexMonthlyResponse,
  PricesMonthlyResponse,
  PriceVolatilityResponse,
} from './apiTypes';
import type {
  ChartSourceMeta,
  CompareBarItem,
  CompareBarProps,
  CompareMetric,
  EvidenceBadge,
  EvidenceStatus,
  GradeRadarProps,
  HeatmapCell,
  ItemId,
  MonthlyPriceLineProps,
  MonthlyVolumeLineProps,
  NaCode,
  Point,
  PriceIndexHeatmapProps,
  PriceIndexHeatmapRow,
  RadarAxisId,
  RadarAxisValue,
  RadarMark,
  RadarSeries,
  SeasonalityCalendarProps,
  SeasonalityInterest,
  SeasonalityShipping,
  Series,
  SlotIndex,
  SparsePriceNotice,
  ValueStatus,
  Ym,
  YmPeriod,
} from './types';

// ---- UI strings (CHART_INTERFACE §4, §5; DESIGN §7) ----

export const NO_TRADE_NOTE = '거래 없음';
export const NO_DATA_LABEL = '데이터 없음';
export const PARTIAL_EVIDENCE_LABEL = '근거 일부';
/** C5 interest row when MK02 has no onset week (무·양파). The mart na_reason stays in `naReason` for the tooltip. */
export const INTEREST_NA_LABEL = '해마다 시작하는 때가 달라요';

export const DEFAULT_HEATMAP_BREAKS: [number, number, number, number] = [70, 85, 115, 130];

export const COMPARE_METRIC_LABEL: Record<CompareMetric, string> = {
  growth_pct: '거래 성장률',
  interest_growth_yoy_rel_pct: '지속 관심 (3개월)', // DESIGN §14.4 screen name (MK01 relative)
  cv_pct: '가격 변동성',
};

/** DQ01 indicator_id whose evidence belongs to each C4 metric. */
export const EVIDENCE_INDICATOR_BY_METRIC: Record<CompareMetric, string> = {
  growth_pct: 'bs01',
  interest_growth_yoy_rel_pct: 'mk01_rel',
  cv_pct: 'bs02',
};

// ---- Month helpers ----

const YM_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Parse 'YYYY-MM'; throws on any other form. */
export function parseYm(ym: string): { year: number; month: number } {
  const m = YM_RE.exec(ym);
  if (!m) throw new Error(`Invalid ym '${ym}' (expected YYYY-MM)`);
  return { year: Number(m[1]), month: Number(m[2]) };
}

export function addMonths(ym: Ym, n: number): Ym {
  const { year, month } = parseYm(ym);
  const idx = year * 12 + (month - 1) + n;
  const y = Math.floor(idx / 12);
  const mo = (idx % 12) + 1;
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}`;
}

/** Every month from `from` to `to`, both inclusive. */
export function monthRange(from: Ym, to: Ym): Ym[] {
  parseYm(from);
  parseYm(to);
  if (from > to) throw new Error(`monthRange: from ${from} is after to ${to}`);
  const out: Ym[] = [];
  for (let ym = from; ym <= to; ym = addMonths(ym, 1)) out.push(ym);
  return out;
}

function periodOf(yms: Ym[]): YmPeriod | null {
  if (yms.length === 0) return null;
  const sorted = [...yms].sort();
  return { from: sorted[0]!, to: sorted[sorted.length - 1]! };
}

function samePeriod(a: YmPeriod, b: YmPeriod): boolean {
  return a.from === b.from && a.to === b.to;
}

// ---- Small guards ----

function slotAt(i: number): SlotIndex {
  if (!Number.isInteger(i) || i < 0 || i > 3) throw new Error(`Slot ${i} out of range (max 4 series)`);
  return i as SlotIndex;
}

/** Never draw a value under the wrong unit: fail loudly if the API unit map changes. */
function assertUnit(units: ApiUnits, column: string, expected: string): void {
  const got = units[column];
  if (got !== expected) throw new Error(`Unit of ${column} is ${String(got)}, expected ${expected}`);
}

function assertUniqueYm(yms: Ym[], context: string): void {
  const seen = new Set<Ym>();
  for (const ym of yms) {
    parseYm(ym);
    if (seen.has(ym)) throw new Error(`${context}: duplicate ym ${ym}`);
    seen.add(ym);
  }
}

// ---- Caption meta ----

/** API meta -> Caption meta. `as_of` null (no fetched_at) becomes '' so the caption can omit it. */
export function toSourceMeta(meta: ApiMeta, period: YmPeriod): ChartSourceMeta {
  const out: ChartSourceMeta = { source: meta.sources.join(' · '), period, asOf: meta.as_of ?? '' };
  if (meta.notes.length > 0) out.notes = [...meta.notes];
  return out;
}

/** Combine metas of several responses (multi-row charts): sources and notes de-duplicated in order, latest as_of. */
export function mergeApiMeta(metas: ApiMeta[]): ApiMeta {
  const sources: string[] = [];
  const notes: string[] = [];
  let asOf: string | null = null;
  for (const m of metas) {
    for (const s of m.sources) if (!sources.includes(s)) sources.push(s);
    for (const n of m.notes) if (!notes.includes(n)) notes.push(n);
    if (m.as_of !== null && (asOf === null || m.as_of > asOf)) asOf = m.as_of;
  }
  return { as_of: asOf, sources, notes };
}

// ---- Evidence (§5) ----

export function toEvidenceBadge(row: EvidenceRow): EvidenceBadge {
  return {
    indicatorId: row.indicator_id,
    status: row.evidence_status,
    naCode: row.na_code as NaCode | null, // DATA_SPEC §7.2.3 codes; passed through
    naReason: row.na_reason,
    coveragePct: row.coverage_pct,
    note: row.evidence_note,
  };
}

/**
 * MK01 `partial` that comes only from the low-volume caution (all observations present, coverage_pct = 100).
 * §5: such a partial is not shown in the chart; the page puts the low-volume note in [근거 보기] instead.
 */
export function isCautionOnlyMk01Partial(row: EvidenceRow): boolean {
  return (
    row.indicator_id.startsWith('mk01_') &&
    row.evidence_status === 'partial' &&
    row.caution === true &&
    row.coverage_pct === 100
  );
}

/** Evidence badge as the chart should see it (§5 priority applied); undefined = nothing to show in the chart. */
export function chartEvidence(row: EvidenceRow | undefined): EvidenceBadge | undefined {
  if (!row || isCautionOnlyMk01Partial(row)) return undefined;
  return toEvidenceBadge(row);
}

/** /evidence response -> the row for one indicator (e.g. 'bs01' for C1, 'bs02' for C2·C3), for `opts.evidence`. */
export function evidenceRowOf(resp: EvidenceResponse, indicatorId: string): EvidenceRow | undefined {
  return resp.data.rows.find((r) => r.indicator_id === indicatorId);
}

// ---- Missing ranges (§5 footnote) ----

export interface MissingRange {
  from: Ym;
  to: Ym;
  label: string; // 'YYYY-MM~YYYY-MM 데이터 없음' (single month: 'YYYY-MM 데이터 없음')
}

/**
 * Runs of consecutive months with value null, for the footnote under a broken line (§5).
 * `shippingMonths` (C5 `toSeasonalityShipping(item).months`): a run made only of months outside the shipping season
 * is a normal off-season gap and is left out. Omitted, empty (no season, e.g. 고추) or all 12 months: every run stays.
 */
export function missingRanges(points: Point[], shippingMonths?: number[]): MissingRange[] {
  const season = shippingMonths && shippingMonths.length > 0 && shippingMonths.length < 12 ? new Set(shippingMonths) : null;
  const out: MissingRange[] = [];
  let start: Ym | null = null;
  let prev: Ym | null = null;
  const close = () => {
    if (start !== null && prev !== null) {
      const offSeasonOnly = season !== null && monthRange(start, prev).every((ym) => !season.has(parseYm(ym).month));
      if (!offSeasonOnly) {
        const label = start === prev ? `${start} ${NO_DATA_LABEL}` : `${start}~${prev} ${NO_DATA_LABEL}`;
        out.push({ from: start, to: prev, label });
      }
    }
    start = null;
  };
  for (const p of points) {
    const gap = prev !== null && addMonths(prev, 1) !== p.ym; // non-adjacent months end a run
    if (p.value === null) {
      if (start === null || gap) {
        close();
        start = p.ym;
      }
    } else {
      close();
    }
    prev = p.ym;
  }
  close();
  return out;
}

// ---- Shared options ----

export interface ChartOptions {
  ariaLabel?: string; // default: generated from item name, metric and period
  testId?: string;
  evidence?: EvidenceRow; // the /evidence row for this chart's indicator (single-item charts)
}

function optionalProps(opts: ChartOptions): { testId?: string; evidence?: EvidenceBadge } {
  const out: { testId?: string; evidence?: EvidenceBadge } = {};
  if (opts.testId !== undefined) out.testId = opts.testId;
  const evidence = chartEvidence(opts.evidence);
  if (evidence) out.evidence = evidence;
  return out;
}

// ---- C1 MonthlyVolumeLine ----

export interface MonthlyVolumeOptions extends ChartOptions {
  /** Chart period. Default: first..last row ym (pass it when the first or last month may have no trades). */
  period?: YmPeriod;
}

/**
 * /market/monthly -> C1. volume_kg / 1000 = tonnes. A month inside the period with no row had no trades
 * (DATA_SPEC §7.2.1): value 0, available, note '거래 없음'. A null volume_kg stays null (status 'na').
 */
export function toMonthlyVolume(resp: MarketMonthlyResponse, opts: MonthlyVolumeOptions = {}): MonthlyVolumeLineProps {
  const { data } = resp;
  assertUnit(data.units, 'volume_kg', 'kg');
  assertUniqueYm(
    data.rows.map((r) => r.ym),
    `${data.item_id} market/monthly`,
  );
  const period = opts.period ?? periodOf(data.rows.map((r) => r.ym));
  if (!period) throw new Error(`${data.item_id} market/monthly: no rows and no period`);

  const byYm = new Map(data.rows.map((r) => [r.ym, r.volume_kg]));
  const points: Point[] = monthRange(period.from, period.to).map((ym) => {
    if (!byYm.has(ym)) return { ym, value: 0, status: 'available', note: NO_TRADE_NOTE };
    const kg = byYm.get(ym) ?? null;
    return kg === null ? { ym, value: null, status: 'na', naReason: null } : { ym, value: kg / 1000, status: 'available' };
  });

  const series: Series = { itemId: data.item_id, name: data.item_name_ko, slot: 0, points };
  const props: MonthlyVolumeLineProps = {
    meta: toSourceMeta(resp.meta, period),
    ariaLabel: opts.ariaLabel ?? `${data.item_name_ko} 월별 도매 거래량 (톤), ${period.from}~${period.to}`,
    ...optionalProps(opts),
    series: [series],
    unitLabel: '톤',
  };
  const footnotes = missingRanges(points).map((r) => r.label); // months with no row are 0, so only null volumes
  if (footnotes.length > 0) props.footnotes = footnotes;
  return props;
}

// ---- C2 MonthlyPriceLine ----

export interface MonthlyPriceOptions extends ChartOptions {
  /** Chart period. Default: first..last ym over all varieties, so every variety shares the x axis. */
  period?: YmPeriod;
  /**
   * Shipping months of the item (`toSeasonalityShipping(item).months`, from /items). Gaps made only of months outside
   * the season are normal and left out of the footnotes (§5). Omitted: every gap is listed.
   */
  shippingMonths?: number[];
}

/** KAMIS variety without its code, for sentences: '햇깐마늘(대서)(04)' -> '햇깐마늘(대서)'. */
export function varietyLabel(variety: string): string {
  return variety.replace(/\(\d+\)$/, '');
}

/** Tooltip and table note on a month filled with another variety's price (DESIGN §7, fe #38). */
export function filledNote(ym: Ym, donorVariety: string): string {
  return `${parseYm(ym).month}월은 ${varietyLabel(donorVariety)} 가격이에요`;
}

/** Shipping months as BUSINESS_ANALYTICS §4.10 writes them: '7–9월', '12–5월'; null for none or all 12. */
export function seasonLabel(months: number[] | undefined): string | null {
  if (!months || months.length === 0 || months.length >= 12) return null;
  const first = months[0]!;
  const last = months[months.length - 1]!;
  return first === last ? `${first}월` : `${first}–${last}월`;
}

/**
 * C2 is not drawn when even all varieties together leave a month of the period without a price (DESIGN §7
 * 자료가 띄엄띄엄인 차트, fe #38): today the six fruits KAMIS surveys only in season. The page shows `text` in grey
 * instead of the chart, without a badge. Returns null when the chart is drawn (or when there are no rows at all).
 * Pass the same `period` and `shippingMonths` as to `toMonthlyPrice`.
 */
export function sparseMonthlyPrice(resp: PricesMonthlyResponse, opts: MonthlyPriceOptions = {}): SparsePriceNotice | null {
  const rows = resp.data.rows;
  if (rows.length === 0) return null;
  const period = opts.period ?? periodOf(rows.map((r) => r.ym))!;
  const yms = monthRange(period.from, period.to);
  const covered = new Set(rows.map((r) => r.ym));
  const coveredMonths = yms.filter((ym) => covered.has(ym)).length;
  if (coveredMonths === yms.length) return null;
  const season = seasonLabel(opts.shippingMonths);
  const why = season ? `제철(${season})에만 도매가격을 조사해서` : '도매가격을 조사하지 않은 달이 있어서';
  return {
    coveredMonths,
    totalMonths: yms.length,
    seasonLabel: season,
    text: `${why} ${yms.length}개월 흐름을 보여 드리기엔 자료가 부족해요. 월별 가격 흐름은 아래 월별 가격 지수에서 볼 수 있어요.`,
  };
}

/**
 * /prices/monthly -> C2, one line per variety.
 *
 * Units: varieties are grouped by their row `unit`, and each group becomes its own chart, so different units are
 * never overlaid on one axis (DESIGN §8.3). Returns one props object per unit group, in first-seen order; today
 * every item has a single unit, so the array has length 1 (empty only if the API returns no rows).
 * A variety whose unit changes between rows is a data error and throws. With several groups, `testId` gets `-0`, `-1`, … .
 *
 * Months without a row (off season or no survey) are null / 'na' so the line breaks; never 0.
 * One-month gap filled by another variety (DESIGN §7, fe #38): when a variety has a price the month before and the
 * month after, and another variety of the same unit has a price in the gap month, the point takes that real price
 * with `filledFrom` and a note (drawn dashed, footnoted). No value is ever made up (no averages). A variety whose every
 * price in the period went into such gaps is not drawn as its own line, so one price is not shown twice (마늘 햇깐마늘).
 * price_days differs between varieties in the same month, so `priceDays` (one value per month) is set only for a
 * single-series chart; with several varieties each available point carries `note: '조사 n일'` instead.
 */
export function toMonthlyPrice(resp: PricesMonthlyResponse, opts: MonthlyPriceOptions = {}): MonthlyPriceLineProps[] {
  const { data } = resp;
  if (data.rows.length === 0) return [];
  assertUnit(data.units, 'month_avg', 'krw');

  // variety -> rows, first-seen order (API orders by variety, then ym)
  const varieties = new Map<string, typeof data.rows>();
  for (const r of data.rows) {
    const list = varieties.get(r.variety) ?? [];
    list.push(r);
    varieties.set(r.variety, list);
  }

  // unit -> varieties
  const groups = new Map<string, string[]>();
  for (const [variety, rows] of varieties) {
    const units = new Set(rows.map((r) => r.unit));
    if (units.size > 1) throw new Error(`${data.item_id} ${variety}: several units (${[...units].join(', ')})`);
    assertUniqueYm(
      rows.map((r) => r.ym),
      `${data.item_id} ${variety} prices/monthly`,
    );
    const unit = rows[0]!.unit;
    groups.set(unit, [...(groups.get(unit) ?? []), variety]);
  }

  const period = opts.period ?? periodOf(data.rows.map((r) => r.ym))!;
  const yms = monthRange(period.from, period.to);
  const meta = toSourceMeta(resp.meta, period);

  return [...groups].map(([unit, allVarieties], g) => {
    const byVariety = new Map(allVarieties.map((v) => [v, new Map(varieties.get(v)!.map((r) => [r.ym, r]))]));

    // One-month gaps that another variety fills: variety -> ym -> donor variety (first donor in API order).
    const fills = new Map<string, Map<Ym, string>>();
    const used = new Set<string>(); // `${donor}|${ym}`
    for (const v of allVarieties) {
      const own = byVariety.get(v)!;
      for (let i = 1; i < yms.length - 1; i++) {
        const ym = yms[i]!;
        if (own.has(ym) || !own.has(yms[i - 1]!) || !own.has(yms[i + 1]!)) continue;
        const donor = allVarieties.find((d) => d !== v && byVariety.get(d)!.has(ym));
        if (donor === undefined) continue;
        if (!fills.has(v)) fills.set(v, new Map());
        fills.get(v)!.set(ym, donor);
        used.add(`${donor}|${ym}`);
      }
    }
    // A donor whose every price in the period filled a gap has no line of its own (a variety that was filled itself
    // always keeps its line, so two varieties filling each other can never both disappear).
    const groupVarieties = allVarieties.filter((v) => {
      if (fills.has(v)) return true;
      const inPeriod = yms.filter((ym) => byVariety.get(v)!.has(ym));
      return inPeriod.length === 0 || !inPeriod.every((ym) => used.has(`${v}|${ym}`));
    });

    const single = groupVarieties.length === 1;
    const priceDays: Record<Ym, number | null> = {};
    const series: Series[] = groupVarieties.map((variety, i) => {
      const own = byVariety.get(variety)!;
      const filled = fills.get(variety);
      const points: Point[] = yms.map((ym) => {
        const donor = filled?.get(ym);
        const r = own.get(ym) ?? (donor !== undefined ? byVariety.get(donor)!.get(ym) : undefined);
        if (single) priceDays[ym] = r ? r.price_days : null;
        if (!r) return { ym, value: null, status: 'na', naReason: null };
        const p: Point = { ym, value: r.month_avg, status: 'available' };
        const notes = [donor !== undefined ? filledNote(ym, donor) : null, single ? null : `조사 ${r.price_days}일`];
        const note = notes.filter((n): n is string => n !== null).join(' · ');
        if (note) p.note = note;
        if (donor !== undefined) p.filledFrom = donor;
        return p;
      });
      return { itemId: data.item_id, name: `${data.item_name_ko} ${variety}`, slot: slotAt(i), points };
    });

    const unitLabel = `원/${unit}`;
    const split = groups.size > 1 ? ` · ${groupVarieties.join(', ')}` : '';
    const props: MonthlyPriceLineProps = {
      meta,
      ariaLabel:
        opts.ariaLabel ?? `${data.item_name_ko} 월평균 도매가격 (${unitLabel})${split}, ${period.from}~${period.to}`,
      ...optionalProps(groups.size > 1 && opts.testId !== undefined ? { ...opts, testId: `${opts.testId}-${g}` } : opts),
      series,
      unitLabel,
    };
    if (single) props.priceDays = priceDays;
    const footnotes = series.flatMap((s, i) => {
      const prefix = single ? '' : `${groupVarieties[i]!}: `;
      const gaps = missingRanges(s.points, opts.shippingMonths).map((r) => `${prefix}${r.label}`);
      // One line per donor: '2025-07, 2026-07: 햇깐마늘(대서) 가격으로 이었어요'
      const byDonor = new Map<string, Ym[]>();
      for (const p of s.points) if (p.filledFrom) byDonor.set(p.filledFrom, [...(byDonor.get(p.filledFrom) ?? []), p.ym]);
      const joined = [...byDonor].map(([donor, months]) => `${prefix}${months.join(', ')}: ${varietyLabel(donor)} 가격으로 이었어요`);
      return [...gaps, ...joined];
    });
    if (footnotes.length > 0) props.footnotes = footnotes;
    return props;
  });
}

// ---- C3 PriceIndexHeatmap ----

export interface PriceIndexHeatmapOptions extends ChartOptions {
  breaks?: [number, number, number, number];
}

/**
 * /price-index/monthly for 1–4 items (chip order) -> C3. Columns = union of ym across items, ascending
 * (24 each today, identical windows). na_reason is the mart value as is.
 * A ym that one item lacks (not expected) becomes an 'na' cell with naReason '데이터 없음'.
 * `evidence` applies only to a single-row heatmap; the props have no per-row evidence.
 */
export function toPriceIndexHeatmap(
  resps: PriceIndexMonthlyResponse[],
  opts: PriceIndexHeatmapOptions = {},
): PriceIndexHeatmapProps {
  if (resps.length < 1 || resps.length > 4) throw new Error(`Heatmap takes 1–4 items, got ${resps.length}`);
  const ids = resps.map((r) => r.data.item_id);
  if (new Set(ids).size !== ids.length) throw new Error(`Heatmap: duplicate items ${ids.join(', ')}`);

  const columns = new Set<Ym>();
  for (const { data } of resps) {
    assertUnit(data.units, 'index_pct', 'index');
    assertUniqueYm(
      data.rows.map((r) => r.ym),
      `${data.item_id} price-index/monthly`,
    );
    for (const r of data.rows) columns.add(r.ym);
  }
  const yms = [...columns].sort();
  const period = periodOf(yms);
  if (!period) throw new Error('Heatmap: no rows');

  const rows: PriceIndexHeatmapRow[] = resps.map(({ data }, i) => {
    const byYm = new Map(data.rows.map((r) => [r.ym, r]));
    const cells: HeatmapCell[] = yms.map((ym) => {
      const r = byYm.get(ym);
      if (!r) {
        return { ym, month: parseYm(ym).month, shippingMonth: false, status: 'na', indexPct: null, naReason: NO_DATA_LABEL };
      }
      return {
        ym: r.ym,
        month: r.month,
        shippingMonth: r.shipping_month,
        status: r.status,
        indexPct: r.index_pct,
        naReason: r.na_reason,
      };
    });
    return { itemId: data.item_id, name: data.item_name_ko, slot: slotAt(i), cells };
  });

  const names = rows.map((r) => r.name).join(', ');
  const optional = optionalProps(resps.length === 1 ? opts : { ...opts, evidence: undefined });
  return {
    meta: toSourceMeta(mergeApiMeta(resps.map((r) => r.meta)), period),
    ariaLabel: opts.ariaLabel ?? `${names} 월별 가격 지수 히트맵, ${period.from}~${period.to}`,
    ...optional,
    rows,
    breaks: opts.breaks ?? DEFAULT_HEATMAP_BREAKS,
  };
}

// ---- C4 CompareBar ----

export interface CompareResponseByMetric {
  growth_pct: MarketResponse;
  interest_growth_yoy_rel_pct: InterestResponse;
  cv_pct: PriceVolatilityResponse;
}

export interface CompareInput<M extends CompareMetric> {
  resp: CompareResponseByMetric[M];
  /** All /evidence rows for this item; the adapter picks EVIDENCE_INDICATOR_BY_METRIC[metric]. */
  evidenceRows?: EvidenceRow[];
}

interface MetricReading {
  value: number | null;
  status: ValueStatus;
  naReason: string | null;
  period: YmPeriod;
  units: ApiUnits;
}

function readMetric(resp: CompareResponseByMetric[CompareMetric], metric: CompareMetric): MetricReading {
  switch (metric) {
    case 'growth_pct': {
      const d = (resp as MarketResponse).data;
      return { value: d.growth_pct, status: d.status, naReason: d.na_reason, period: { from: d.recent_from, to: d.recent_to }, units: d.units };
    }
    case 'interest_growth_yoy_rel_pct': {
      const d = (resp as InterestResponse).data;
      return {
        value: d.interest_growth_yoy_rel_pct,
        status: d.rel_status,
        naReason: d.rel_na_reason,
        period: { from: d.latest_from, to: d.latest_to },
        units: d.units,
      };
    }
    case 'cv_pct': {
      const d = (resp as PriceVolatilityResponse).data;
      return { value: d.cv_pct, status: d.status, naReason: d.na_reason, period: { from: d.window_from, to: d.window_to }, units: d.units };
    }
  }
}

/**
 * 2–4 candidates (chip order) -> C4. Bars keep the input order; never sorted by value (BI02).
 * comparable = false when any candidate's period differs; the caption period then spans all of them.
 * Evidence is attached per bar (insufficient affects only that bar); MK01 caution-only partial is dropped (§5).
 * Values are not changed by evidence status.
 */
export function toCompareBar<M extends CompareMetric>(
  inputs: CompareInput<M>[],
  metric: M,
  opts: Omit<ChartOptions, 'evidence'> = {},
): CompareBarProps {
  if (inputs.length < 2 || inputs.length > 4) throw new Error(`CompareBar takes 2–4 items, got ${inputs.length}`);
  const ids = inputs.map((x) => x.resp.data.item_id);
  if (new Set(ids).size !== ids.length) throw new Error(`CompareBar: duplicate items ${ids.join(', ')}`);

  const indicatorId = EVIDENCE_INDICATOR_BY_METRIC[metric];
  const bars: CompareBarItem[] = inputs.map((input, i) => {
    const m = readMetric(input.resp, metric);
    assertUnit(m.units, metric, 'pct');
    const bar: CompareBarItem = {
      itemId: input.resp.data.item_id,
      name: input.resp.data.item_name_ko,
      slot: slotAt(i),
      value: m.value,
      status: m.status,
      naReason: m.naReason,
      period: m.period,
    };
    const evidence = chartEvidence(input.evidenceRows?.find((r) => r.indicator_id === indicatorId));
    if (evidence) bar.evidence = evidence;
    return bar;
  });

  const first = bars[0]!.period;
  const comparable = bars.every((b) => samePeriod(b.period, first));
  const period: YmPeriod = comparable
    ? first
    : { from: bars.map((b) => b.period.from).sort()[0]!, to: bars.map((b) => b.period.to).sort().at(-1)! };

  const props: CompareBarProps = {
    meta: toSourceMeta(mergeApiMeta(inputs.map((x) => x.resp.meta)), period),
    ariaLabel: opts.ariaLabel ?? `${COMPARE_METRIC_LABEL[metric]} 비교: ${bars.map((b) => b.name).join(', ')}`,
    metric,
    unitLabel: '%',
    bars,
    comparable,
  };
  if (opts.testId !== undefined) props.testId = opts.testId;
  return props;
}

// ---- C5 SeasonalityCalendar ----

const WEEK_ORDINAL = ['첫째', '둘째', '셋째', '넷째', '다섯째'] as const;

/** Thursday of ISO week `week` in ISO year `year` (UTC). Week 1 is the week with 4 January. */
export function isoWeekThursday(year: number, week: number): Date {
  if (!Number.isInteger(week) || week < 1 || week > 53) throw new Error(`ISO week ${week} out of range`);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const mondayWeek1 = Date.UTC(year, 0, 4 - ((jan4.getUTCDay() + 6) % 7));
  const thursday = new Date(mondayWeek1 + ((week - 1) * 7 + 3) * 86_400_000);
  if (week === 53 && thursday.getUTCFullYear() !== year) throw new Error(`${year} has no ISO week 53`);
  return thursday;
}

/** Week of the month from the day of the month: ⌈day ÷ 7⌉ -> '첫째 주' … '다섯째 주'. */
export function weekOfMonthLabel(day: number): string {
  return `${WEEK_ORDINAL[Math.ceil(day / 7) - 1]!} 주`;
}

/**
 * AI 글 속 `ISO 4주차` → `1월 넷째 주` (12/31 혜인: 다른 화면과 같은 말로). 그 주의 목요일이 든 달·주로 바꿔요.
 * 해는 올해 기준이라 하루 이틀 차이가 날 수 있어요(주 단위 안내라 괜찮음). 글의 숫자는 그대로예요.
 */
export function isoWeekText(text: string, year: number = new Date().getFullYear()): string {
  return text.replace(/ISO\s*(\d{1,2})\s*주(?:차)?/g, (all, w: string) => {
    try {
      const d = isoWeekThursday(year, Number(w));
      return `${d.getUTCMonth() + 1}월 ${weekOfMonthLabel(d.getUTCDate())}`;
    } catch {
      return all;
    }
  });
}

/**
 * AI 글의 주를 놓을 해(민지 리뷰 12/31 01:44 1번): 그 글이 쓴 근거의 가장 늦은 `fetched_at` 해(= 리포트 `meta.as_of`와 같은 기준).
 * 근거 날짜가 없으면 글을 만든 해. 오늘 해를 쓰면 1/1부터 출하 달력(데이터 기준 해)과 주가 어긋나고, 지난해 리포트의 주가 바뀌어요.
 */
export function dataYear(d: { created_at?: string | null; result?: { evidence?: Array<{ fetched_at: string | null }> } | null }): number | undefined {
  const at = (d.result?.evidence ?? []).map((e) => e.fetched_at ?? '').filter(Boolean).sort().pop() || d.created_at || '';
  const y = Number(at.slice(0, 4));
  return Number.isInteger(y) && y > 2000 ? y : undefined;
}

/** Shipping season -> months from start to end, across the year end when start > end. */
export function seasonMonths(start: number, end: number): number[] {
  for (const m of [start, end]) if (!Number.isInteger(m) || m < 1 || m > 12) throw new Error(`Month ${m} out of range`);
  const out: number[] = [];
  for (let m = start; ; m = (m % 12) + 1) {
    out.push(m);
    if (m === end) return out;
  }
}

export function toSeasonalityShipping(item: ItemApi): SeasonalityShipping {
  const s = item.shipping_season;
  if (s === null) return { status: 'na', seasonType: null, months: [], naReason: NO_DATA_LABEL };
  if (s.status === 'na') return { status: 'na', seasonType: s.season_type, months: [], naReason: s.na_reason };
  if (s.season_type === 'year_round') {
    return { status: 'available', seasonType: 'year_round', months: seasonMonths(1, 12), naReason: null };
  }
  if (s.season_start_month === null || s.season_end_month === null) {
    throw new Error(`${item.item_id} shipping season: seasonal without start/end month`);
  }
  return {
    status: 'available',
    seasonType: s.season_type,
    months: seasonMonths(s.season_start_month, s.season_end_month),
    naReason: null,
  };
}

/** MK02 onset -> interest row. No input yet (API not connected) -> 'pending'. */
export function toSeasonalityInterest(onset: OnsetInput | undefined, baseYear: number): SeasonalityInterest {
  if (onset === undefined) return { status: 'pending' };
  if (onset.status === 'na') return { status: 'na', naReason: onset.na_reason ?? NO_DATA_LABEL };
  if (onset.onset_week === null || onset.basis === null) throw new Error('MK02 onset: available without week or basis');
  const thursday = isoWeekThursday(baseYear, onset.onset_week);
  return {
    status: 'available',
    onsetWeek: onset.onset_week,
    onsetMonth: thursday.getUTCMonth() + 1,
    weekLabel: weekOfMonthLabel(thursday.getUTCDate()),
    onsetDate: thursday.toISOString().slice(0, 10),
    basis: onset.basis,
  };
}

/** Last 12 months of /price-index/monthly, placed in month order 1–12 (values as is, not averaged). */
export function lastTwelvePriceCells(resp: PriceIndexMonthlyResponse): { cells: HeatmapCell[]; period: YmPeriod } {
  const { data } = resp;
  assertUnit(data.units, 'index_pct', 'index');
  assertUniqueYm(
    data.rows.map((r) => r.ym),
    `${data.item_id} price-index/monthly`,
  );
  const last = [...data.rows].sort((a, b) => (a.ym < b.ym ? -1 : 1)).slice(-12);
  if (last.length !== 12) throw new Error(`${data.item_id} price-index/monthly: ${last.length} rows, need 12`);
  const cells: HeatmapCell[] = last
    .map((r) => ({
      ym: r.ym,
      month: r.month,
      shippingMonth: r.shipping_month,
      status: r.status,
      indexPct: r.index_pct,
      naReason: r.na_reason,
    }))
    .sort((a, b) => a.month - b.month);
  if (new Set(cells.map((c) => c.month)).size !== 12) throw new Error(`${data.item_id}: last 12 rows are not 12 months`);
  return { cells, period: { from: last[0]!.ym, to: last[11]!.ym } };
}

export interface SeasonalityCalendarInput {
  item: ItemApi; // one entry of /items data
  itemsMeta: ApiMeta;
  priceIndex?: PriceIndexMonthlyResponse; // same item; required for 'calendar', not used by 'band'
  onset?: OnsetInput; // MK02, when the API carries it
  onsetMeta?: ApiMeta;
}

export interface SeasonalityCalendarOptions extends ChartOptions {
  variant?: 'calendar' | 'band'; // default 'calendar'
  /** Caption period for 'band' (no price row). 'calendar' uses the last 12 months of the price index. */
  period?: YmPeriod;
  /** Year for the ISO week -> date. Default: year of the latest as_of among the inputs. */
  baseYear?: number;
  breaks?: [number, number, number, number];
}

/**
 * /items + /price-index/monthly (+ MK02 onset) -> C5 (DESIGN §8.5).
 * calendar: interest start, shipping months, and the price row (last 12 months of the C3 cells, same colours);
 * band (report season band): interest start and shipping only, price = null; priceIndex not needed, pass opts.period.
 */
export function toSeasonalityCalendar(
  input: SeasonalityCalendarInput,
  opts: SeasonalityCalendarOptions = {},
): SeasonalityCalendarProps {
  const { item, priceIndex } = input;
  const variant = opts.variant ?? 'calendar';
  if (variant === 'calendar' && !priceIndex) throw new Error(`C5 calendar ${item.item_id}: price index required`);
  if (priceIndex && priceIndex.data.item_id !== item.item_id) {
    throw new Error(`C5: price index is for ${priceIndex.data.item_id}, item is ${item.item_id}`);
  }
  const usePrice = variant === 'calendar' ? priceIndex : undefined;
  const metas = [input.itemsMeta, ...(usePrice ? [usePrice.meta] : []), ...(input.onsetMeta ? [input.onsetMeta] : [])];
  const meta = mergeApiMeta(metas);
  const baseYear = opts.baseYear ?? (meta.as_of ? Number(meta.as_of.slice(0, 4)) : NaN);
  if (input.onset !== undefined && !Number.isInteger(baseYear)) {
    throw new Error('C5: no as_of to pick the base year; pass baseYear');
  }

  const price = usePrice ? lastTwelvePriceCells(usePrice) : null;
  const period = price?.period ?? opts.period;
  if (!period) throw new Error(`C5 band ${item.item_id}: pass opts.period for the caption`);
  const props: SeasonalityCalendarProps = {
    meta: toSourceMeta(meta, period),
    ariaLabel:
      opts.ariaLabel ??
      `${item.item_name_ko} 계절성 ${variant === 'band' ? '띠' : '달력'} (관심 시작·출하${variant === 'band' ? '' : '·가격 최근 12개월'})`,
    ...optionalProps(opts),
    itemId: item.item_id,
    name: item.item_name_ko,
    variant,
    interest: toSeasonalityInterest(input.onset, baseYear),
    shipping: toSeasonalityShipping(item),
    price: price ? price.cells : null,
  };
  if (variant === 'calendar') props.breaks = opts.breaks ?? DEFAULT_HEATMAP_BREAKS;
  return props;
}

// ---- C6 GradeRadar ----

/** Axes from the top, clockwise; fixed on every screen (DESIGN §8.6). */
export const RADAR_AXES: readonly RadarAxisId[] = ['bs01', 'bs02', 'mk01_rel'];
export const RADAR_AXIS_LABEL: Record<RadarAxisId, string> = {
  bs01: '거래 성장률',
  bs02: '가격 안정성', // outside = preferred on every axis, so the price axis is named for stability (DESIGN §8.6)
  mk01_rel: '지속 관심 (3개월)',
};
/** Name of the original value in the tooltip and table: the CV itself is volatility (DESIGN §8.6 축 이름). */
export const RADAR_VALUE_LABEL: Record<RadarAxisId, string> = {
  bs01: COMPARE_METRIC_LABEL.growth_pct,
  bs02: COMPARE_METRIC_LABEL.cv_pct,
  mk01_rel: COMPARE_METRIC_LABEL.interest_growth_yoy_rel_pct,
};
/** Small grey text after the axis name (DESIGN §8.6); no badge. */
export const RADAR_MARK_LABEL: Record<RadarMark, string> = { partial_evidence: '근거 일부', caution: '주의' };

/**
 * The two guide lines next to the radar, always shown (DESIGN v0.7.14 §8.6 '안내 두 줄', text as written there; fe #81).
 * Without a cohort size the count is left out (DESIGN gives no wording for that case).
 */
export function radarGuide(cohortSize: number | null): [string, string] {
  const notScore = '점수나 순위가 아니에요';
  return [
    cohortSize === null ? `백분위 = 비교한 품목 안의 위치. ${notScore}` : `백분위 = 비교한 품목 ${cohortSize}개 안의 위치. ${notScore}`,
    '가격 안정성 = 가격 변동성이 낮을수록 높음. 가격이 싸다는 뜻은 아니에요',
  ];
}

const EVIDENCE_STATUSES: readonly EvidenceStatus[] = ['sufficient', 'partial', 'insufficient', 'not_applicable'];

export interface GradeRadarOptions extends Omit<ChartOptions, 'evidence'> {
  /** Per item, the /evidence row of mk01_rel (`evidenceRowOf(resp, 'mk01_rel')`). Missing = keep the partial mark. */
  evidence?: Partial<Record<ItemId, EvidenceRow>>;
}

/**
 * One axis's marks ('근거 일부'·'주의') and their server reasons, by the radar's rules. Also used by the 4-1 table, which
 * shows the reasons under 근거 because the 4-1 radar has no tooltip (fe #94 민지 리뷰 12/31 01:44 2번).
 */
export function axisMarks(
  flags: ReadonlyArray<{ input_id: string; kind: RadarMark; reason: string | null }>,
  axis: string,
  mk01Row: EvidenceRow | undefined,
): { marks: RadarMark[]; markReasons: string[] } {
  const marks: RadarMark[] = [];
  const markReasons: string[] = [];
  for (const f of flags) {
    if (f.input_id !== axis) continue;
    if (axis === 'mk01_rel' && f.kind === 'caution') continue; // MK01 caution: [근거 보기] only
    if (axis === 'mk01_rel' && f.kind === 'partial_evidence' && mk01Row && isCautionOnlyMk01Partial(mk01Row)) continue;
    if (!marks.includes(f.kind)) marks.push(f.kind);
    if (f.reason) markReasons.push(f.reason);
  }
  return { marks, markReasons };
}

function radarAxis(c: GradeComponentApi | undefined, axis: RadarAxisId, item: ItemGradeApi, units: ApiUnits, mk01Row: EvidenceRow | undefined): RadarAxisValue {
  if (!c) {
    return {
      axis, percentile: null, value: null, unitLabel: '%', status: 'na', naReason: null, period: null, comparedWith: null,
      source: null, fetchedAt: null, evidenceStatus: null, marks: [], markReasons: [],
    };
  }
  assertUnit(units, axis, 'pct');
  const { marks, markReasons } = axisMarks(item.flags, axis, mk01Row);
  const ev = c.evidence_status as EvidenceStatus | null;
  return {
    axis,
    percentile: c.percentile,
    value: c.value,
    unitLabel: '%',
    status: c.status,
    naReason: c.na_reason,
    period: c.period ? { from: c.period.from, to: c.period.to } : null,
    comparedWith: c.compared_with ? { from: c.compared_with.from, to: c.compared_with.to } : null,
    source: c.source,
    fetchedAt: c.fetched_at,
    evidenceStatus: ev !== null && EVIDENCE_STATUSES.includes(ev) ? ev : null,
    marks,
    markReasons,
  };
}

function radarSeries(item: ItemGradeApi, slot: SlotIndex, units: ApiUnits, evidence: GradeRadarOptions['evidence']): RadarSeries {
  const axes = RADAR_AXES.map((axis) =>
    radarAxis(item.components.find((c) => c.input_id === axis), axis, item, units, evidence?.[item.item_id]),
  ) as RadarSeries['axes'];
  // Draw only a whole triangle: an item with any N/A input is not drawn from the other axes (fe #72).
  const drawable = item.status === 'available' && axes.every((a) => a.percentile !== null);
  const naReason = drawable ? null : (item.na_reason ?? axes.find((a) => a.naReason)?.naReason ?? null);
  return { itemId: item.item_id, name: item.item_name_ko, slot, drawable, naReason, axes };
}

/** Caption period: every axis period of every series (the axes have different windows, as C4 with differing periods). */
function radarPeriod(series: RadarSeries[]): YmPeriod {
  const ps = series.flatMap((s) => s.axes.map((a) => a.period)).filter((p): p is YmPeriod => p !== null);
  if (ps.length === 0) return { from: '', to: '' };
  return { from: ps.map((p) => p.from).sort()[0]!, to: ps.map((p) => p.to).sort().at(-1)! };
}

/**
 * /items/{id}/grade (single, slot 0) or /grades + chip item IDs (compare, slots 0–3 in chip order) -> C6.
 * Percentiles are passed through (already 'higher = preferred'); no area, sum or mean is computed (fe #72).
 */
export function toGradeRadar(
  resp: ItemGradeResponse | GradesResponse,
  opts: GradeRadarOptions & { variant: 'single' } | GradeRadarOptions & { variant: 'compare'; itemIds: ItemId[] },
): GradeRadarProps {
  let series: RadarSeries[];
  if (opts.variant === 'single') {
    const d = (resp as ItemGradeResponse).data;
    series = [radarSeries(d, 0, d.units, opts.evidence)];
  } else {
    const d = (resp as GradesResponse).data;
    const ids = opts.itemIds;
    if (ids.length < 2 || ids.length > 4) throw new Error(`GradeRadar compare takes 2–4 items, got ${ids.length}`);
    if (new Set(ids).size !== ids.length) throw new Error(`GradeRadar: duplicate items ${ids.join(', ')}`);
    series = ids.map((id, i) => {
      const item = d.items.find((x) => x.item_id === id);
      if (!item) throw new Error(`GradeRadar: ${id} not in /grades`);
      return radarSeries(item, slotAt(i), d.units, opts.evidence);
    });
  }
  const cohort = (resp.data as { cohort: { cohort_size: number } }).cohort;
  const names = series.map((s) => s.name).join(', ');
  const props: GradeRadarProps = {
    meta: toSourceMeta(resp.meta, radarPeriod(series)),
    ariaLabel: opts.ariaLabel ?? `소싱 지표 백분위 레이더: ${names}`,
    variant: opts.variant,
    series,
    cohortSize: cohort ? cohort.cohort_size : null,
  };
  if (opts.testId !== undefined) props.testId = opts.testId;
  return props;
}
