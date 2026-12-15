// Unit tests for the chart adapters (CHART_INTERFACE §6, TECHSTACK v0.6 §4.7).
// Cases follow src/components/charts/adapters.examples.md. Fixtures are small hand-written rows using the values
// listed there; the mart CSVs stay out of this public repository, so whole-mart counts (384 cells, 90 na) are not
// repeated here.

import { describe, expect, it } from 'vitest';

import {
  DEFAULT_HEATMAP_BREAKS,
  INTEREST_NA_LABEL,
  NO_TRADE_NOTE,
  evidenceRowOf,
  isoWeekThursday,
  missingRanges,
  seasonLabel,
  seasonMonths,
  sparseMonthlyPrice,
  toCompareBar,
  toMonthlyPrice,
  toMonthlyVolume,
  toPriceIndexHeatmap,
  toSeasonalityCalendar,
  toSeasonalityInterest,
  toSeasonalityShipping,
  varietyLabel,
  weekOfMonthLabel,
} from '../../../src/components/charts/adapters';
import type {
  ApiMeta,
  EvidenceResponse,
  EvidenceRow,
  InterestResponse,
  ItemApi,
  MarketMonthlyResponse,
  MarketResponse,
  PriceIndexMonthlyResponse,
  PriceIndexRow,
  PricesMonthlyResponse,
  PriceVolatilityResponse,
} from '../../../src/components/charts/apiTypes';
import type { Point } from '../../../src/components/charts/types';

const AS_OF = '2026-12-02';
const meta = (sources: string[], notes: string[] = []): ApiMeta => ({ as_of: AS_OF, sources, notes });

function evidence(indicator_id: string, status: EvidenceRow['evidence_status'], extra: Partial<EvidenceRow> = {}): EvidenceRow {
  return {
    indicator_id,
    evidence_status: status,
    na_code: null,
    na_reason: null,
    coverage_pct: 100,
    caution: false,
    evidence_note: null,
    ...extra,
  };
}

// ---- C1 ----

describe('C1 toMonthlyVolume', () => {
  const resp: MarketMonthlyResponse = {
    data: {
      item_id: 'F08',
      item_name_ko: '단감',
      units: { volume_kg: 'kg' },
      rows: [
        { ym: '2021-05', volume_kg: 2120 },
        // 2021-06: no row (no trades)
        { ym: '2021-07', volume_kg: 3140 },
      ],
    },
    meta: meta(['aT 공영도매시장 정산정보']),
  };

  it('converts kg to tonnes and fills a month without a row as 0 with 거래 없음', () => {
    const props = toMonthlyVolume(resp);
    expect(props.unitLabel).toBe('톤');
    expect(props.series[0]!.points).toEqual([
      { ym: '2021-05', value: 2.12, status: 'available' },
      { ym: '2021-06', value: 0, status: 'available', note: NO_TRADE_NOTE },
      { ym: '2021-07', value: 3.14, status: 'available' },
    ]);
    expect(props.meta).toEqual({ source: 'aT 공영도매시장 정산정보', period: { from: '2021-05', to: '2021-07' }, asOf: AS_OF });
  });

  it('does not report no-trade months as missing', () => {
    expect(missingRanges(toMonthlyVolume(resp).series[0]!.points)).toEqual([]);
  });

  it('throws when the volume unit is not kg', () => {
    const bad = { ...resp, data: { ...resp.data, units: { volume_kg: 't' } } };
    expect(() => toMonthlyVolume(bad)).toThrow(/Unit of volume_kg/);
  });
});

// ---- C2 ----

describe('C2 toMonthlyPrice', () => {
  const priceMeta = meta(['KAMIS'], ['시장 가격 ≠ 매입 원가']);

  it('one variety: one chart with priceDays and null months for no survey', () => {
    const resp: PricesMonthlyResponse = {
      data: {
        item_id: 'F08',
        item_name_ko: '단감',
        units: { month_avg: 'krw' },
        rows: [
          { variety: '부유(00)', ym: '2025-11', month_avg: 40000, unit: '10kg', grade: '상품', price_days: 20 },
          { variety: '부유(00)', ym: '2026-02', month_avg: 42000, unit: '10kg', grade: '상품', price_days: 18 },
        ],
      },
      meta: priceMeta,
    };
    const charts = toMonthlyPrice(resp);
    expect(charts).toHaveLength(1);
    const c = charts[0]!;
    expect(c.unitLabel).toBe('원/10kg');
    expect(c.series[0]!.name).toBe('단감 부유(00)');
    expect(c.priceDays?.['2025-11']).toBe(20);
    expect(c.priceDays?.['2026-01']).toBeNull();
    expect(c.series[0]!.points.find((p) => p.ym === '2026-01')).toEqual({ ym: '2026-01', value: null, status: 'na', naReason: null });
    expect(c.meta.notes).toEqual(['시장 가격 ≠ 매입 원가']);
  });

  it('two varieties with the same unit: one chart, two slots, 조사 n일 notes, no priceDays', () => {
    const resp: PricesMonthlyResponse = {
      data: {
        item_id: 'F04',
        item_name_ko: '사과',
        units: { month_avg: 'krw' },
        rows: [
          { variety: '후지(05)', ym: '2025-09', month_avg: 60000, unit: '10kg', grade: '상품', price_days: 20 },
          { variety: '홍로(07)', ym: '2025-09', month_avg: 70000, unit: '10kg', grade: '상품', price_days: 20 },
          { variety: '홍로(07)', ym: '2025-10', month_avg: 73645, unit: '10kg', grade: '상품', price_days: 11 },
        ],
      },
      meta: priceMeta,
    };
    const charts = toMonthlyPrice(resp);
    expect(charts).toHaveLength(1);
    const [fuji, hongro] = charts[0]!.series;
    expect([fuji!.slot, hongro!.slot]).toEqual([0, 1]);
    expect(charts[0]!.priceDays).toBeUndefined();
    expect(fuji!.points.find((p) => p.ym === '2025-10')).toEqual({ ym: '2025-10', value: null, status: 'na', naReason: null });
    expect(hongro!.points.find((p) => p.ym === '2025-10')).toEqual({
      ym: '2025-10',
      value: 73645,
      status: 'available',
      note: '조사 11일',
    });
  });

  it('two units: two charts, never one axis', () => {
    const resp: PricesMonthlyResponse = {
      data: {
        item_id: 'F04',
        item_name_ko: '사과',
        units: { month_avg: 'krw' },
        rows: [
          { variety: 'A', ym: '2025-10', month_avg: 1, unit: '10kg', grade: '상품', price_days: 1 },
          { variety: 'B', ym: '2025-10', month_avg: 1, unit: '5kg', grade: '상품', price_days: 1 },
        ],
      },
      meta: priceMeta,
    };
    expect(toMonthlyPrice(resp).map((c) => c.unitLabel)).toEqual(['원/10kg', '원/5kg']);
  });
});

describe('C2 one-month gap filled by another variety (DESIGN §7, fe #38)', () => {
  type Row = [variety: string, ym: string, price: number, days: number];
  const garlic = (rows: Row[]): PricesMonthlyResponse => ({
    data: {
      item_id: 'V07',
      item_name_ko: '마늘',
      units: { month_avg: 'krw' },
      rows: rows.map(([variety, ym, month_avg, price_days]) => ({ variety, ym, month_avg, unit: '20kg', grade: '상품', price_days })),
    },
    meta: meta(['KAMIS']),
  });
  const P = '깐마늘(대서)(03)';
  const N = '햇깐마늘(대서)(04)';
  // zip v4 values: 깐마늘 2025-06 185,573 · 2025-08 152,080; 햇깐마늘 2025-07 154,400 (조사 23일)
  const base: Row[] = [
    [P, '2025-06', 185573, 20],
    [P, '2025-08', 152080, 21],
    [N, '2025-07', 154400, 23],
  ];

  it('takes the real price of the other variety, never an average, and drops the donor line used up by fills', () => {
    const [c] = toMonthlyPrice(garlic(base));
    expect(c!.series.map((s) => s.name)).toEqual([`마늘 ${P}`]);
    expect(c!.series[0]!.points[1]).toEqual({
      ym: '2025-07',
      value: 154400,
      status: 'available',
      note: '7월은 햇깐마늘(대서) 가격이에요',
      filledFrom: N,
    });
    expect(c!.priceDays).toEqual({ '2025-06': 20, '2025-07': 23, '2025-08': 21 }); // single line: the donor's days
    expect(c!.footnotes).toEqual(['2025-07: 햇깐마늘(대서) 가격으로 이었어요']);
  });

  it('keeps the donor line when it also has prices outside the gaps', () => {
    const [c] = toMonthlyPrice(garlic([...base, [N, '2025-08', 150000, 5]]));
    expect(c!.series.map((s) => s.name)).toEqual([`마늘 ${P}`, `마늘 ${N}`]);
    expect(c!.series[0]!.points[1]!.note).toBe('7월은 햇깐마늘(대서) 가격이에요 · 조사 23일');
    expect(c!.priceDays).toBeUndefined();
    expect(c!.footnotes).toEqual([`${P}: 2025-07: 햇깐마늘(대서) 가격으로 이었어요`, `${N}: 2025-06 데이터 없음`]);
  });

  it('does not fill a gap of two months, an edge month, or a month no other variety has', () => {
    const two = toMonthlyPrice(garlic([[P, '2025-05', 1, 1], [P, '2025-08', 1, 1], [N, '2025-06', 2, 1], [N, '2025-07', 2, 1]]))[0]!;
    expect(two.series[0]!.points.some((p) => p.filledFrom)).toBe(false);
    const edge = toMonthlyPrice(garlic([[P, '2025-06', 1, 1], [N, '2025-07', 2, 1]]))[0]!;
    expect(edge.series[0]!.points.some((p) => p.filledFrom)).toBe(false);
    const none = toMonthlyPrice(garlic([[P, '2025-06', 1, 1], [P, '2025-08', 1, 1]]))[0]!;
    expect(none.series[0]!.points[1]).toEqual({ ym: '2025-07', value: null, status: 'na', naReason: null });
  });

  it('two varieties filling each other keep both lines', () => {
    const c = toMonthlyPrice(garlic([[P, '2025-05', 1, 1], [N, '2025-06', 2, 1], [P, '2025-07', 1, 1], [N, '2025-08', 2, 1], [P, '2025-09', 1, 1], [N, '2025-10', 2, 1]]))[0]!;
    expect(c.series.map((s) => s.name)).toEqual([`마늘 ${P}`, `마늘 ${N}`]);
  });

  it('varietyLabel drops the KAMIS code', () => {
    expect(varietyLabel(N)).toBe('햇깐마늘(대서)');
    expect(varietyLabel('수박')).toBe('수박');
  });
});

describe('C2 sparse prices: no chart, one grey sentence (DESIGN §7, fe #38)', () => {
  const rows = (yms: string[]): PricesMonthlyResponse => ({
    data: {
      item_id: 'F01',
      item_name_ko: '딸기',
      units: { month_avg: 'krw' },
      rows: yms.map((ym) => ({ variety: '설향(00)', ym, month_avg: 1, unit: '2kg', grade: '상품', price_days: 1 })),
    },
    meta: meta(['KAMIS']),
  });
  const period = { from: '2024-12', to: '2026-11' };
  const strawberry = ['2024-12', '2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04'];

  it('딸기 11 of 24 months: the sentence with the BS02 season', () => {
    expect(sparseMonthlyPrice(rows(strawberry), { period, shippingMonths: [12, 1, 2, 3, 4, 5] })).toEqual({
      coveredMonths: 11,
      totalMonths: 24,
      seasonLabel: '12–5월',
      text: '제철(12–5월)에만 도매가격을 조사해서 24개월 흐름을 보여 드리기엔 자료가 부족해요. 월별 가격 흐름은 아래 월별 가격 지수에서 볼 수 있어요.',
    });
  });

  it('every month covered (by any variety): null, the chart is drawn', () => {
    const all = Array.from({ length: 24 }, (_, i) => `${i === 0 ? '2024' : i <= 12 ? '2025' : '2026'}-${String(i === 0 ? 12 : ((i - 1) % 12) + 1).padStart(2, '0')}`);
    expect(sparseMonthlyPrice(rows(all), { period })).toBeNull();
    expect(sparseMonthlyPrice(rows([]), { period })).toBeNull();
  });

  it('a year-round item with an empty month gets the sentence without a season', () => {
    expect(sparseMonthlyPrice(rows(['2024-12']), { period, shippingMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] })?.text).toMatch(
      /^도매가격을 조사하지 않은 달이 있어서 24개월/,
    );
  });

  it('seasonLabel in the form of BUSINESS_ANALYTICS §4.10', () => {
    expect(seasonLabel([7, 8, 9])).toBe('7–9월');
    expect(seasonLabel([10, 11, 12, 1, 2])).toBe('10–2월');
    expect(seasonLabel([5])).toBe('5월');
    expect(seasonLabel([])).toBeNull();
    expect(seasonLabel(undefined)).toBeNull();
  });
});

describe('missingRanges', () => {
  const pts = (spec: Array<[string, number | null]>): Point[] =>
    spec.map(([ym, value]) => (value === null ? { ym, value, status: 'na', naReason: null } : { ym, value, status: 'available' }));

  const points = pts([
    ['2025-02', 1],
    ['2025-03', null],
    ['2025-04', null],
    ['2025-05', 1],
    ['2026-01', null],
    ['2026-02', 1],
  ]);

  it('labels each run of null months', () => {
    expect(missingRanges(points).map((r) => r.label)).toEqual(['2025-03~2025-04 데이터 없음', '2026-01 데이터 없음']);
  });

  it('drops runs that are only off-season months (단감 shipping 10–2)', () => {
    expect(missingRanges(points, [10, 11, 12, 1, 2]).map((r) => r.label)).toEqual(['2026-01 데이터 없음']);
  });
});

// ---- C3 ----

function indexRows(from: string, values: Array<[boolean, number | null, string | null]>): PriceIndexRow[] {
  const [y0, m0] = from.split('-').map(Number) as [number, number];
  return values.map(([shipping, idx, reason], i) => {
    const n = y0 * 12 + (m0 - 1) + i;
    const year = Math.floor(n / 12);
    const month = (n % 12) + 1;
    return {
      ym: `${year}-${String(month).padStart(2, '0')}`,
      month,
      shipping_month: shipping,
      status: idx === null ? 'na' : 'available',
      index_pct: idx,
      na_reason: reason,
    };
  });
}

function indexResp(item_id: string, item_name_ko: string, rows: PriceIndexRow[]): PriceIndexMonthlyResponse {
  return { data: { item_id, item_name_ko, units: { index_pct: 'index' }, rows }, meta: meta(['KAMIS']) };
}

/** 24 months 2024-12–2026-11, with the 단감 cells from the examples at 2025-03, 2025-12, 2026-01. */
function dangamIndex(): PriceIndexMonthlyResponse {
  const rows = indexRows(
    '2024-12',
    Array.from({ length: 24 }, () => [true, 100, null] as [boolean, number | null, string | null]),
  );
  const set = (ym: string, shipping: boolean, idx: number | null, reason: string | null) => {
    const r = rows.find((x) => x.ym === ym)!;
    Object.assign(r, { shipping_month: shipping, index_pct: idx, status: idx === null ? 'na' : 'available', na_reason: reason });
  };
  set('2025-03', false, null, '출하 기간 아님');
  set('2025-12', true, 87.1, null);
  set('2026-01', true, null, '조사 가격 없음');
  return indexResp('F08', '단감', rows);
}

describe('C3 toPriceIndexHeatmap', () => {
  it('passes cells through with the mart na_reason and default breaks', () => {
    const props = toPriceIndexHeatmap([dangamIndex()]);
    const cells = props.rows[0]!.cells;
    expect(cells).toHaveLength(24);
    expect(cells.find((c) => c.ym === '2025-12')).toMatchObject({ shippingMonth: true, status: 'available', indexPct: 87.1, naReason: null });
    expect(cells.find((c) => c.ym === '2026-01')).toMatchObject({ shippingMonth: true, status: 'na', indexPct: null, naReason: '조사 가격 없음' });
    expect(cells.find((c) => c.ym === '2025-03')).toMatchObject({ shippingMonth: false, status: 'na', naReason: '출하 기간 아님' });
    expect(props.breaks).toEqual([85, 95, 105, 115]);
    expect(props.meta.period).toEqual({ from: '2024-12', to: '2026-11' });
  });

  it('keeps chip order as slots', () => {
    const strawberry = indexResp('F01', '딸기', dangamIndex().data.rows);
    const props = toPriceIndexHeatmap([dangamIndex(), strawberry]);
    expect(props.rows.map((r) => [r.name, r.slot])).toEqual([
      ['단감', 0],
      ['딸기', 1],
    ]);
  });

  it('rejects more than four items and duplicates', () => {
    const d = dangamIndex();
    expect(() => toPriceIndexHeatmap([d, d])).toThrow(/duplicate/);
    expect(() => toPriceIndexHeatmap([])).toThrow(/1–4/);
  });
});

// ---- C4 ----

function market(item_id: string, item_name_ko: string, growth: number | null, na_reason: string | null = null): MarketResponse {
  return {
    data: {
      item_id,
      item_name_ko,
      status: growth === null ? 'na' : 'available',
      na_reason,
      growth_pct: growth,
      recent_from: '2025-11',
      recent_to: '2026-10',
      units: { growth_pct: 'pct' },
    },
    meta: meta(['aT 공영도매시장 정산정보']),
  };
}

function interest(item_id: string, item_name_ko: string, rel: number): InterestResponse {
  return {
    data: {
      item_id,
      item_name_ko,
      rel_status: 'available',
      rel_na_reason: null,
      interest_growth_yoy_rel_pct: rel,
      latest_from: '2026-08',
      latest_to: '2026-10',
      units: { interest_growth_yoy_rel_pct: 'pct' },
    },
    meta: meta(['네이버 데이터랩']),
  };
}

function volatility(item_id: string, item_name_ko: string, cv: number, window_from = '2023-12'): PriceVolatilityResponse {
  return {
    data: {
      item_id,
      item_name_ko,
      status: 'available',
      na_reason: null,
      cv_pct: cv,
      window_from,
      window_to: '2026-11',
      units: { cv_pct: 'pct' },
    },
    meta: meta(['KAMIS']),
  };
}

describe('C4 toCompareBar', () => {
  it('growth_pct: input order, na bar with its reason, insufficient evidence on that bar only', () => {
    const reason = '건고추는 도매시장 경유 거래가 적어(연 약 540톤) 시장 규모를 나타내지 못함';
    const props = toCompareBar(
      [
        { resp: market('F01', '딸기', 7.2), evidenceRows: [evidence('bs01', 'sufficient')] },
        {
          resp: market('V08', '고추', null, reason),
          evidenceRows: [evidence('bs01', 'insufficient', { na_code: 'insufficient_coverage' })],
        },
      ],
      'growth_pct',
    );
    expect(props.bars.map((b) => b.name)).toEqual(['딸기', '고추']);
    expect(props.bars[0]).toMatchObject({ value: 7.2, status: 'available' });
    expect(props.bars[0]!.evidence?.status).toBe('sufficient');
    expect(props.bars[1]).toMatchObject({ value: null, status: 'na', naReason: reason });
    expect(props.bars[1]!.evidence).toMatchObject({ status: 'insufficient', naCode: 'insufficient_coverage' });
    expect(props.comparable).toBe(true);
  });

  it('MK01 caution-only partial is not shown; bars are not sorted by value', () => {
    const props = toCompareBar(
      [
        { resp: interest('F04', '사과', -14.1), evidenceRows: [evidence('mk01_rel', 'partial', { caution: true, coverage_pct: 100 })] },
        { resp: interest('F08', '단감', 20.1), evidenceRows: [evidence('mk01_rel', 'sufficient')] },
      ],
      'interest_growth_yoy_rel_pct',
    );
    expect(props.bars.map((b) => [b.name, b.value])).toEqual([
      ['사과', -14.1],
      ['단감', 20.1],
    ]);
    expect(props.bars[0]!.evidence).toBeUndefined();
    expect(props.bars[1]!.evidence?.status).toBe('sufficient');
    expect(props.ariaLabel).toContain('지속 관심 (3개월)');
  });

  it('cv_pct: BS02 caution partial stays 근거 일부 (the MK01 exception does not apply)', () => {
    const props = toCompareBar(
      [
        { resp: volatility('F08', '단감', 10.4), evidenceRows: [evidence('bs02', 'partial', { coverage_pct: 80 })] },
        { resp: volatility('F05', '포도', 8.2), evidenceRows: [evidence('bs02', 'partial', { caution: true, coverage_pct: 100 })] },
        { resp: volatility('V01', '배추', 28.5) },
      ],
      'cv_pct',
    );
    expect(props.bars.map((b) => b.evidence?.status)).toEqual(['partial', 'partial', undefined]);
  });

  it('different periods: comparable false and the caption spans all of them', () => {
    const props = toCompareBar(
      [{ resp: volatility('F08', '단감', 10.4) }, { resp: volatility('F05', '포도', 8.2, '2024-11') }],
      'cv_pct',
    );
    expect(props.comparable).toBe(false);
    expect(props.meta.period).toEqual({ from: '2023-12', to: '2026-11' });
  });

  it('takes 2–4 items', () => {
    expect(() => toCompareBar([{ resp: volatility('F08', '단감', 1) }], 'cv_pct')).toThrow(/2–4/);
  });
});

// ---- C5 ----

function item(item_id: string, item_name_ko: string, season: ItemApi['shipping_season']): ItemApi {
  return { item_id, item_name_ko, item_name_en: '', item_group: 'Fruit', shipping_season: season };
}

const seasonal = (start: number, end: number): ItemApi['shipping_season'] => ({
  status: 'available',
  na_reason: null,
  season_type: 'seasonal',
  basis: 'kamis',
  season_start_month: start,
  season_end_month: end,
});

describe('C5 shipping months', () => {
  it('crosses the year end when start > end', () => {
    expect(seasonMonths(12, 5)).toEqual([12, 1, 2, 3, 4, 5]);
    expect(seasonMonths(10, 2)).toEqual([10, 11, 12, 1, 2]);
    expect(seasonMonths(5, 7)).toEqual([5, 6, 7]);
  });

  it('year-round is all 12 months; na keeps the mart reason', () => {
    const yearRound = toSeasonalityShipping(
      item('V01', '배추', { status: 'available', na_reason: null, season_type: 'year_round', basis: 'kamis', season_start_month: null, season_end_month: null }),
    );
    expect(yearRound.months).toHaveLength(12);
    const reason = '건조·저장 품목이라 출하 시즌을 판단하지 않음 (공영도매시장 거래가 적음)';
    expect(
      toSeasonalityShipping(
        item('V08', '고추', { status: 'na', na_reason: reason, season_type: null, basis: null, season_start_month: null, season_end_month: null }),
      ),
    ).toEqual({ status: 'na', seasonType: null, months: [], naReason: reason });
  });
});

describe('C5 interest start (ISO week Thursday, week of month = ⌈day ÷ 7⌉)', () => {
  const cases: Array<[string, number, string, number, string]> = [
    ['딸기', 43, '2026-10-22', 10, '넷째 주'],
    ['포도', 31, '2026-07-30', 7, '다섯째 주'],
    ['감귤', 40, '2026-10-01', 10, '첫째 주'],
    ['단감', 37, '2026-09-10', 9, '둘째 주'],
    ['마늘', 18, '2026-04-30', 4, '다섯째 주'],
  ];

  it.each(cases)('%s week %i -> %s (%i월 %s)', (_name, week, date, month, label) => {
    expect(toSeasonalityInterest({ onset_week: week, basis: 'shopping', status: 'available', na_reason: null }, 2026)).toMatchObject({
      status: 'available',
      onsetWeek: week,
      onsetDate: date,
      onsetMonth: month,
      weekLabel: label,
    });
  });

  it('na keeps the mart reason; no input is pending', () => {
    expect(toSeasonalityInterest({ onset_week: null, basis: null, status: 'na', na_reason: '예년 시작 주가 일정하지 않음' }, 2026)).toEqual({
      status: 'na',
      naReason: '예년 시작 주가 일정하지 않음',
    });
    expect(toSeasonalityInterest(undefined, 2026)).toEqual({ status: 'pending' });
    expect(INTEREST_NA_LABEL).toBe('해마다 시작하는 때가 달라요');
  });

  it('helpers', () => {
    expect(isoWeekThursday(2026, 1).toISOString().slice(0, 10)).toBe('2026-01-01');
    expect(weekOfMonthLabel(29)).toBe('다섯째 주');
    expect(isoWeekThursday(2026, 53).toISOString().slice(0, 10)).toBe('2026-12-31'); // 2026 starts on a Thursday
    expect(() => isoWeekThursday(2025, 53)).toThrow(/no ISO week 53/);
  });
});

describe('C5 toSeasonalityCalendar', () => {
  it('calendar: price row is the last 12 months placed by month 1–12', () => {
    const props = toSeasonalityCalendar(
      { item: item('F08', '단감', seasonal(10, 2)), itemsMeta: meta(['KAMIS']), priceIndex: dangamIndex() },
      { baseYear: 2026 },
    );
    expect(props.variant).toBe('calendar');
    expect(props.price?.map((c) => c.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(props.price?.[11]?.ym).toBe('2025-12');
    expect(props.price?.[0]).toMatchObject({ ym: '2026-01', naReason: '조사 가격 없음' });
    expect(props.meta.period).toEqual({ from: '2025-12', to: '2026-11' });
    expect(props.breaks).toEqual(DEFAULT_HEATMAP_BREAKS);
    expect(props.shipping.months).toEqual([10, 11, 12, 1, 2]);
    expect(props.interest).toEqual({ status: 'pending' });
  });

  it('band: no price row and needs a caption period', () => {
    const input = { item: item('F02', '수박', seasonal(5, 7)), itemsMeta: meta(['KAMIS']) };
    expect(() => toSeasonalityCalendar(input, { variant: 'band' })).toThrow(/period/);
    const props = toSeasonalityCalendar(input, { variant: 'band', period: { from: '2025-12', to: '2026-11' } });
    expect(props.price).toBeNull();
    expect(props.breaks).toBeUndefined();
  });

  it('calendar without a price index throws', () => {
    expect(() => toSeasonalityCalendar({ item: item('F08', '단감', seasonal(10, 2)), itemsMeta: meta(['KAMIS']) })).toThrow(/price index required/);
  });
});

// ---- Footnotes (§5) and /evidence ----

describe('footnotes for missing months', () => {
  const volume = (rows: MarketMonthlyResponse['data']['rows']): MarketMonthlyResponse => ({
    data: { item_id: 'F08', item_name_ko: '단감', units: { volume_kg: 'kg' }, rows },
    meta: meta(['aT 공영도매시장 정산정보']),
  });

  it('C1: no footnote for no-trade months (0), one for a null volume', () => {
    expect(toMonthlyVolume(volume([{ ym: '2021-05', volume_kg: 1 }, { ym: '2021-07', volume_kg: 1 }])).footnotes).toBeUndefined();
    const props = toMonthlyVolume(volume([{ ym: '2021-05', volume_kg: 1 }, { ym: '2021-06', volume_kg: null }, { ym: '2021-07', volume_kg: 1 }]));
    expect(props.footnotes).toEqual(['2021-06 데이터 없음']);
  });

  const price = (rows: Array<[string, string]>): PricesMonthlyResponse => ({
    data: {
      item_id: 'F04',
      item_name_ko: '사과',
      units: { month_avg: 'krw' },
      rows: rows.map(([variety, ym]) => ({ variety, ym, month_avg: 1, unit: '10kg', grade: '상품', price_days: 1 })),
    },
    meta: meta(['KAMIS']),
  });

  it('C2 one variety: gap listed; left out when it is only off-season months', () => {
    const resp = price([
      ['후지(05)', '2025-11'],
      ['후지(05)', '2026-02'],
    ]);
    expect(toMonthlyPrice(resp)[0]!.footnotes).toEqual(['2025-12~2026-01 데이터 없음']);
    expect(toMonthlyPrice(resp, { shippingMonths: [3, 4, 5, 6, 7, 8, 9, 10, 11] })[0]!.footnotes).toBeUndefined();
  });

  it('C2 several varieties: each footnote names its variety', () => {
    const resp = price([
      ['후지(05)', '2025-09'],
      ['홍로(07)', '2025-09'],
      ['홍로(07)', '2025-10'],
    ]);
    expect(toMonthlyPrice(resp)[0]!.footnotes).toEqual(['후지(05): 2025-10 데이터 없음']);
  });
});

describe('evidenceRowOf', () => {
  const resp: EvidenceResponse = {
    data: {
      item_id: 'F01',
      item_name_ko: '딸기',
      units: {},
      rows: [evidence('bs01', 'sufficient'), evidence('bs02', 'partial', { evidence_note: '관측 18/24개월' })],
    },
    meta: meta(['mart']),
  };

  it('picks the row for one indicator; undefined when absent', () => {
    expect(evidenceRowOf(resp, 'bs02')?.evidence_status).toBe('partial');
    expect(evidenceRowOf(resp, 'mk01')).toBeUndefined();
  });
});
