// BI04 / D22v: live API -> chart adapters -> rendered components. Every drawn cell must carry the API value as it
// came (nothing recomputed), and the counts must match the mart numbers in CHART_INTERFACE §6 and DESIGN §16.4.
// Needs the local Compose backend (fresh-adventure-data, `docker compose up -d`); skipped when it does not answer.
// Mart CSV files are not read and not kept in this repository. Base URL: BI04_API_URL (default http://127.0.0.1:8000,
// the Compose backend port; set it when BACKEND_PORT is changed, e.g. BI04_API_URL=http://127.0.0.1:18000).
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  CompareBar,
  GradeRadar,
  MonthlyPriceLine,
  MonthlyVolumeLine,
  PriceIndexHeatmap,
  SeasonalityCalendar,
  evidenceRowOf,
  isCautionOnlyMk01Partial,
  sparseMonthlyPrice,
  toCompareBar,
  toGradeRadar,
  toMonthlyPrice,
  toMonthlyVolume,
  toPriceIndexHeatmap,
  toSeasonalityCalendar,
  toSeasonalityShipping,
  type EvidenceResponse,
  type GradesResponse,
  type ItemGradeResponse,
  type ItemsResponse,
  type MarketMonthlyResponse,
  type OnsetResponse,
  type PriceIndexMonthlyResponse,
  type PricesMonthlyResponse,
} from '../../src/components/charts';
import { PALETTE, heatStep } from '../../src/components/charts/theme';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const BASE = (env.BI04_API_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '');

async function apiUp(): Promise<boolean> {
  try {
    return (await fetch(`${BASE}/v1/health/db`, { signal: AbortSignal.timeout(2000) })).ok;
  } catch {
    return false;
  }
}
const UP = await apiUp();

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}/v1${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

// Mart numbers (zip v6, 2026-12-28; only C1 changed from zip v5): CHART_INTERFACE §6, DESIGN §16.4.
const EXPECT = {
  items: 16,
  c1: { cells: 1136, rows: 1133, zeroMonths: 3 }, // 16 × 71 months (2021-01 to 2026-11); 단감 2021-06, 2022-06, 2026-07 have no trade
  // filled: 마늘 깐마늘 July 2021–2026 take 햇깐마늘 prices (fe #38). page: the 24-month window of the price index,
  // where the six fruits KAMIS surveys only in season get the sentence instead of the chart and 마늘 has 2 filled months.
  c2: { charts: 16, values: 951, filled: 6, page: { sparse: ['F01', 'F03', 'F05', 'F06', 'F07', 'F08'], filled: 2 } },
  c3: { cells: 384, na: 90 },
  c4: { bars: 48, na: 1 }, // 3 metrics × 16; 고추 growth is na
  // onset: MK02 interest-start cells (one per item with an onset week); onsetNa: 무 V03, 양파 V05 (one text cell each).
  c5: { price: 192, priceNa: 46, shipping: 128, onset: 14, onsetNa: 2 },
  // Sourcing report season band (DESIGN §16.1, variant 'band'): 12 cells per item, no price row; same shipping and
  // interest-start months as the calendar. onsetNa: 무 V03, 양파 V05 have no interest-start cell and one grey line (fe #64).
  c5band: { cells: 192, shipping: 128, onset: 14, onsetNa: 2 },
  // 후보 비교 P1 (DESIGN §16.1): 16 items as 4 groups of 4 candidates; C3 4 rows and C4 4 bars × 3 metrics per group.
  compare4: { groups: 4, heatRows: 16, bars: 48 },
  evidence: { charts: 32 }, // C1 (bs01) + C2 (bs02) per item
  // C6 radar (CHART_INTERFACE §6): 16 items × 3 axes on 4-1, and 4 groups of 4 candidates on 후보 비교 (/grades).
  // na: 고추 V08 is outside the cohort (BS01 na), so its three cells have no percentile and it is not drawn.
  c6: { cells: 48, na: 3, compareCells: 48 },
};
const BREAKS = [70, 85, 115, 130] as const; // fe #55 A안
const EVIDENCE_KIND: Record<string, string> = { sufficient: 'chart', partial: 'partial', insufficient: 'insufficient', not_applicable: 'not_applicable' };

type Cell = Record<string, string>;
function cells(html: string): Cell[] {
  return [...html.matchAll(/<td ([^>]*)>/g)].map((m) =>
    Object.fromEntries([...m[1]!.matchAll(/([a-zA-Z-]+)="([^"]*)"/g)].map((a) => [a[1]!, a[2]!])),
  );
}
const same = (got: string | undefined, want: number | null) => (want === null ? got === '' : got !== '' && Math.abs(Number(got) - want) < 1e-9);

interface Item {
  id: string;
  name: string;
  monthly: MarketMonthlyResponse;
  prices: PricesMonthlyResponse;
  index: PriceIndexMonthlyResponse;
  evidence: EvidenceResponse;
  onset: OnsetResponse;
  market: Parameters<typeof toCompareBar<'growth_pct'>>[0][number]['resp'];
  interest: Parameters<typeof toCompareBar<'interest_growth_yoy_rel_pct'>>[0][number]['resp'];
  volatility: Parameters<typeof toCompareBar<'cv_pct'>>[0][number]['resp'];
  grade: ItemGradeResponse;
}

/** The onset cell's week as the screen writes it, '11월 셋째 주' (the month and week of that ISO week's Thursday).
 * Written out here rather than imported, so the test does not repeat the adapter's own rule. */
const WEEK_ORD = ['첫째', '둘째', '셋째', '넷째', '다섯째'];
const weekText = (thursday: Date): string => `${thursday.getUTCMonth() + 1}월 ${WEEK_ORD[Math.ceil(thursday.getUTCDate() / 7) - 1]} 주`;

describe.skipIf(!UP)(`BI04 reconciliation against the local API (${BASE})`, () => {
  let items: ItemsResponse;
  let data: Item[];

  beforeAll(async () => {
    items = await get<ItemsResponse>('/items');
    data = [];
    // One item at a time (9 requests each): the local backend is a single worker.
    for (const it of items.data) {
      data.push(
        await (async () => {
        const p = `/items/${it.item_id}`;
        const [monthly, prices, index, evidence, onset, market, interest, volatility, grade] = await Promise.all([
          get<MarketMonthlyResponse>(`${p}/market/monthly`),
          get<PricesMonthlyResponse>(`${p}/prices/monthly`),
          get<PriceIndexMonthlyResponse>(`${p}/price-index/monthly`),
          get<EvidenceResponse>(`${p}/evidence`),
          get<OnsetResponse>(`${p}/onset`),
          get<Item['market']>(`${p}/market`),
          get<Item['interest']>(`${p}/interest`),
          get<Item['volatility']>(`${p}/price-volatility`),
          get<ItemGradeResponse>(`${p}/grade`),
        ]);
        return { id: it.item_id, name: it.item_name_ko, monthly, prices, index, evidence, onset, market, interest, volatility, grade };
        })(),
      );
    }
  }, 60_000);

  it('16 items', () => {
    expect(data).toHaveLength(EXPECT.items);
  });

  it('C1 monthly volume: API rows as tonnes, months without a row are 0 (거래 없음)', () => {
    let n = 0;
    let zero = 0;
    let rows = 0;
    const bad: string[] = [];
    for (const d of data) {
      const byYm = new Map(d.monthly.data.rows.map((r) => [r.ym, r.volume_kg === null ? null : r.volume_kg / 1000]));
      rows += byYm.size;
      const drawn = cells(renderToStaticMarkup(<MonthlyVolumeLine {...toMonthlyVolume(d.monthly)} />)).filter((c) => c['data-ym']);
      for (const c of drawn) {
        const want = byYm.has(c['data-ym']!) ? byYm.get(c['data-ym']!)! : 0;
        if (!byYm.has(c['data-ym']!)) zero++;
        if (!same(c['data-value'], want) || c['data-status'] !== 'available') bad.push(`${d.id} ${c['data-ym']}`);
        n++;
      }
    }
    expect(bad).toEqual([]);
    expect({ cells: n, rows, zeroMonths: zero }).toEqual(EXPECT.c1);
  });

  it('C2 monthly price: every API row drawn with its value, filled months carry the other variety\'s real price', () => {
    let charts = 0;
    let values = 0;
    let filled = 0;
    const bad: string[] = [];
    for (const d of data) {
      const want = new Map(d.prices.data.rows.map((r) => [`${d.name} ${r.variety}|${r.ym}`, r.month_avg]));
      const seen = new Set<string>();
      for (const props of toMonthlyPrice(d.prices)) {
        charts++;
        for (const c of cells(renderToStaticMarkup(<MonthlyPriceLine {...props} />)).filter((x) => x['data-ym'])) {
          // A filled month (fe #38) is checked against the variety it came from.
          const from = c['data-filled-from'];
          if (from) filled++;
          const key = from ? `${d.name} ${from}|${c['data-ym']}` : `${c['data-series']}|${c['data-ym']}`;
          const w = want.get(key) ?? null;
          if (w !== null) seen.add(key);
          if (!same(c['data-value'], w) || c['data-status'] !== (w === null ? 'na' : 'available')) bad.push(`${d.id} ${key}`);
        }
      }
      if (seen.size !== want.size) bad.push(`${d.id} drawn ${seen.size}/${want.size}`);
      values += seen.size;
    }
    expect(bad).toEqual([]);
    expect({ charts, values, filled }).toEqual({ charts: EXPECT.c2.charts, values: EXPECT.c2.values, filled: EXPECT.c2.filled });
  });

  it('C2 on the page window (24 months of the price index): items without a price every month get the sentence', () => {
    const sparse: string[] = [];
    let filled = 0;
    for (const d of data) {
      const rows = d.index.data.rows;
      const period = { from: rows[0]!.ym, to: rows[rows.length - 1]!.ym };
      const item = items.data.find((i) => i.item_id === d.id)!;
      const notice = sparseMonthlyPrice(d.prices, { period, shippingMonths: toSeasonalityShipping(item).months });
      if (notice) {
        sparse.push(d.id);
        expect(notice.text).toContain(`제철(${notice.seasonLabel})에만`);
        expect(notice.coveredMonths).toBe(new Set(d.prices.data.rows.filter((r) => r.ym >= period.from && r.ym <= period.to).map((r) => r.ym)).size);
      } else {
        for (const props of toMonthlyPrice(d.prices, { period })) filled += props.series.flatMap((s) => s.points).filter((p) => p.filledFrom).length;
      }
    }
    expect({ sparse, filled }).toEqual(EXPECT.c2.page);
  });

  it('C3 price-index heatmap: status, value, colour step, na reason', () => {
    let n = 0;
    let na = 0;
    const bad: string[] = [];
    for (let g = 0; g < data.length; g += 4) {
      const group = data.slice(g, g + 4);
      const rows = new Map(group.flatMap((d) => d.index.data.rows.map((r) => [`${d.id}|${r.ym}`, r] as const)));
      const html = renderToStaticMarkup(<PriceIndexHeatmap {...toPriceIndexHeatmap(group.map((d) => d.index))} />);
      for (const c of cells(html).filter((x) => x['data-ym'])) {
        const where = `${c['data-item']} ${c['data-ym']}`;
        const r = rows.get(`${c['data-item']}|${c['data-ym']}`);
        if (!r) {
          bad.push(`${where} no API row`);
          continue;
        }
        const cls = c['class'] ?? '';
        const colour = r.status === 'na' ? cls.includes('fa-hm-na') : cls.includes(`fa-hm-${heatStep(r.index_pct!, [...BREAKS])}`);
        const reason = r.status !== 'na' || (c['title'] ?? '').endsWith(r.na_reason ?? '');
        if (c['data-status'] !== r.status || !same(c['data-value'], r.index_pct) || !colour || !reason) bad.push(where);
        n++;
        if (r.status === 'na') na++;
      }
    }
    expect(bad).toEqual([]);
    expect({ cells: n, na }).toEqual(EXPECT.c3);
  });

  it('C4 compare bars: growth, relative interest, volatility as the API sends them', () => {
    const metrics = [
      ['growth_pct', (d: Item) => d.market, 'status'],
      ['interest_growth_yoy_rel_pct', (d: Item) => d.interest, 'rel_status'],
      ['cv_pct', (d: Item) => d.volatility, 'status'],
    ] as const;
    let n = 0;
    let na = 0;
    const bad: string[] = [];
    for (const [metric, resp, statusCol] of metrics) {
      for (let g = 0; g < data.length; g += 4) {
        const group = data.slice(g, g + 4);
        const props = toCompareBar(
          group.map((d) => ({ resp: resp(d), evidenceRows: d.evidence.data.rows })) as Parameters<typeof toCompareBar>[0],
          metric,
        );
        for (const c of cells(renderToStaticMarkup(<CompareBar {...props} />)).filter((x) => x['data-metric'])) {
          const d = group.find((x) => x.id === c['data-item'])!;
          const api = resp(d).data as unknown as Record<string, unknown>;
          const want = (api[metric] as number | null) ?? null;
          if (c['data-status'] !== api[statusCol] || !same(c['data-value'], want)) bad.push(`${metric} ${d.id}`);
          n++;
          if (c['data-status'] === 'na') na++;
        }
      }
    }
    expect(bad).toEqual([]);
    expect({ bars: n, na }).toEqual(EXPECT.c4);
  });

  it('C5 seasonality calendar: last 12 index months, shipping months, MK02 interest-start week', () => {
    let price = 0;
    let priceNa = 0;
    let shipping = 0;
    let onset = 0;
    let onsetNa = 0;
    const bad: string[] = [];
    for (const d of data) {
      const item = items.data.find((i) => i.item_id === d.id)!;
      const props = toSeasonalityCalendar({ item, itemsMeta: items.meta, priceIndex: d.index, onset: d.onset.data, onsetMeta: d.onset.meta });
      const html = renderToStaticMarkup(<SeasonalityCalendar {...props} />);
      const all = cells(html);
      const last12 = new Map(d.index.data.rows.slice(-12).map((r) => [r.ym, r]));
      for (const c of all.filter((x) => x['data-ym'])) {
        const r = last12.get(c['data-ym']!);
        if (!r || r.month !== Number(c['data-month']) || c['data-status'] !== r.status || !same(c['data-value'], r.index_pct)) {
          bad.push(`${d.id} ${c['data-ym']}`);
          continue;
        }
        price++;
        if (r.status === 'na') priceNa++;
      }
      const s = item.shipping_season;
      const want = new Set<number>();
      if (s && s.status === 'available') {
        if (s.season_type === 'year_round') for (let k = 1; k <= 12; k++) want.add(k);
        else for (let k = s.season_start_month!; ; k = (k % 12) + 1) {
          want.add(k);
          if (k === s.season_end_month) break;
        }
      }
      const got = new Set(all.filter((x) => x['data-shipping'] === 'true').map((x) => Number(x['data-month'])));
      if (got.size !== want.size || [...want].some((k) => !got.has(k))) bad.push(`${d.id} shipping`);
      shipping += got.size;

      // Interest row: the API week as is (ISO week in the cell text), in the month of that week's Thursday.
      const o = d.onset.data;
      const starts = all.filter((x) => x['data-onset'] === 'true');
      if (o.status === 'na') {
        const na = /<tr data-row="interest">.*?<\/tr>/s.exec(html)?.[0] ?? '';
        if (starts.length !== 0 || !na.includes('data-status="na"') || !na.includes(`title="${o.na_reason}"`)) bad.push(`${d.id} onset na`);
        else onsetNa++;
      } else {
        const year = Number(props.meta.asOf!.slice(0, 4));
        const jan4 = Date.UTC(year, 0, 4);
        const thursday = new Date(jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * 86_400_000 + ((o.onset_week! - 1) * 7 + 3) * 86_400_000);
        if (starts.length !== 1 || Number(starts[0]!['data-month']) !== thursday.getUTCMonth() + 1 || !(starts[0]!['title'] ?? '').includes(weekText(thursday))) {
          bad.push(`${d.id} onset ${o.onset_week}`);
        } else onset++;
      }
    }
    expect(bad).toEqual([]);
    expect({ price, priceNa, shipping, onset, onsetNa }).toEqual(EXPECT.c5);
  });

  it('C5 season band (sourcing report): shipping months and MK02 interest-start week, no price row', () => {
    let n = 0;
    let shipping = 0;
    let onset = 0;
    let onsetNa = 0;
    const bad: string[] = [];
    for (const d of data) {
      const item = items.data.find((i) => i.item_id === d.id)!;
      const period = { from: d.index.data.rows.at(-12)!.ym, to: d.index.data.rows.at(-1)!.ym };
      const props = toSeasonalityCalendar(
        { item, itemsMeta: items.meta, onset: d.onset.data, onsetMeta: d.onset.meta },
        { variant: 'band', period },
      );
      const html = renderToStaticMarkup(<SeasonalityCalendar {...props} />);
      const all = cells(html);
      // Report stacks bare bands (fe #64): same cells, no legend or caption
      const bare = renderToStaticMarkup(<SeasonalityCalendar {...props} bare />);
      if (JSON.stringify(cells(bare)) !== JSON.stringify(all) || bare.includes('<figcaption') || bare.includes('fa-legend')) bad.push(`${d.id} bare`);
      if (props.price !== null || !html.includes('fa-season--band') || all.some((x) => x['data-ym'] || x['data-row'])) bad.push(`${d.id} price row`);
      if (all.length !== 12 || all.map((x) => Number(x['data-month'])).join() !== '1,2,3,4,5,6,7,8,9,10,11,12') bad.push(`${d.id} cells`);
      n += all.length;

      const s = item.shipping_season;
      const want = new Set<number>();
      if (s && s.status === 'available') {
        if (s.season_type === 'year_round') for (let k = 1; k <= 12; k++) want.add(k);
        else for (let k = s.season_start_month!; ; k = (k % 12) + 1) {
          want.add(k);
          if (k === s.season_end_month) break;
        }
      }
      const got = new Set(all.filter((x) => x['data-shipping'] === 'true').map((x) => Number(x['data-month'])));
      if (got.size !== want.size || [...want].some((k) => !got.has(k))) bad.push(`${d.id} shipping`);
      shipping += got.size;

      // Interest start: the API week as is, in the month of that week's Thursday; none when MK02 is na.
      const o = d.onset.data;
      const starts = all.filter((x) => x['data-onset'] === 'true');
      const note = /<p class="fa-season__note"[^>]*>([^<]*)<\/p>/.exec(html);
      if (o.status === 'na') {
        // One grey line under the band, same sentence as the calendar (fe #64)
        if (starts.length !== 0 || note?.[1] !== '관심 시작: 해마다 시작하는 때가 달라요' || !note[0].includes(`title="${o.na_reason}"`)) bad.push(`${d.id} onset na`);
        else onsetNa++;
      } else {
        if (note) bad.push(`${d.id} note`);
        const year = Number(props.meta.asOf!.slice(0, 4));
        const jan4 = Date.UTC(year, 0, 4);
        const thursday = new Date(jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * 86_400_000 + ((o.onset_week! - 1) * 7 + 3) * 86_400_000);
        const c = starts[0];
        const cls = c?.['class'] ?? '';
        const colour = c?.['data-shipping'] === 'true' ? cls.includes('fa-sb-both') : cls.includes('fa-sb-onset');
        if (starts.length !== 1 || Number(c!['data-month']) !== thursday.getUTCMonth() + 1 || !(c!['title'] ?? '').includes(weekText(thursday)) || !colour) {
          bad.push(`${d.id} onset ${o.onset_week}`);
        } else onset++;
      }
    }
    expect(bad).toEqual([]);
    expect({ cells: n, shipping, onset, onsetNa }).toEqual(EXPECT.c5band);
  });

  it('후보 비교 P1: 4 candidates keep chip order and 4 palette colours in C3 and C4', () => {
    const dots = (html: string) => [...html.matchAll(/class="fa-dot" style="background:([^"]+)"/g)].map((m) => m[1]);
    const colours = PALETTE.slice(0, 4);
    let groups = 0;
    let heatRows = 0;
    let bars = 0;
    const bad: string[] = [];
    expect(new Set(colours).size).toBe(4);
    for (let g = 0; g < data.length; g += 4) {
      const group = data.slice(g, g + 4);
      const ids = group.map((d) => d.id).join();
      const heat = toPriceIndexHeatmap(group.map((d) => d.index));
      if (heat.rows.map((r) => r.itemId).join() !== ids || heat.rows.map((r) => r.slot).join() !== '0,1,2,3') bad.push(`C3 ${ids}`);
      if (dots(renderToStaticMarkup(<PriceIndexHeatmap {...heat} />)).join() !== colours.join()) bad.push(`C3 ${ids} colours`);
      heatRows += heat.rows.length;
      for (const [metric, resp] of [
        ['growth_pct', (d: Item) => d.market],
        ['interest_growth_yoy_rel_pct', (d: Item) => d.interest],
        ['cv_pct', (d: Item) => d.volatility],
      ] as const) {
        const props = toCompareBar(
          group.map((d) => ({ resp: resp(d), evidenceRows: d.evidence.data.rows })) as Parameters<typeof toCompareBar>[0],
          metric,
        );
        if (props.bars.map((b) => b.itemId).join() !== ids || props.bars.map((b) => b.slot).join() !== '0,1,2,3') bad.push(`C4 ${metric} ${ids}`);
        if (dots(renderToStaticMarkup(<CompareBar {...props} />)).join() !== colours.join()) bad.push(`C4 ${metric} ${ids} colours`);
        bars += props.bars.length;
      }
      groups++;
    }
    expect(bad).toEqual([]);
    expect({ groups, heatRows, bars }).toEqual(EXPECT.compare4);
  });

  it('evidence badge on C1 (bs01) and C2 (bs02) follows /evidence', () => {
    let n = 0;
    const bad: string[] = [];
    for (const d of data) {
      const pairs: Array<[string, string]> = [
        ['bs01', renderToStaticMarkup(<MonthlyVolumeLine {...toMonthlyVolume(d.monthly, { evidence: evidenceRowOf(d.evidence, 'bs01') })} />)],
        ...toMonthlyPrice(d.prices, { evidence: evidenceRowOf(d.evidence, 'bs02') }).map(
          (p) => ['bs02', renderToStaticMarkup(<MonthlyPriceLine {...p} />)] as [string, string],
        ),
      ];
      for (const [ind, html] of pairs) {
        const row = evidenceRowOf(d.evidence, ind)!;
        const got = /data-evidence="([a-z_]+)"/.exec(html)?.[1];
        if (got !== EVIDENCE_KIND[row.evidence_status]) bad.push(`${d.id} ${ind}`);
        if (row.evidence_status === 'partial' && !html.includes('근거 일부')) bad.push(`${d.id} ${ind} caption`);
        n++;
      }
    }
    expect(bad).toEqual([]);
    expect(n).toBe(EXPECT.evidence.charts);
  });

  it('C6 grade radar (4-1): every axis cell carries the API percentile, value, status and marks', () => {
    let n = 0;
    let na = 0;
    const bad: string[] = [];
    for (const d of data) {
      const g = d.grade.data;
      const mk01 = evidenceRowOf(d.evidence, 'mk01_rel');
      const html = renderToStaticMarkup(
        <GradeRadar {...toGradeRadar(d.grade, { variant: 'single', ...(mk01 ? { evidence: { [d.id]: mk01 } } : {}) })} />,
      );
      if (!html.includes(`비교한 품목 ${g.cohort.cohort_size}개 안의 위치`)) bad.push(`${d.id} guide n`);
      const drawable = g.components.every((c) => c.status === 'available');
      if (drawable === html.includes('data-drawable="false"')) bad.push(`${d.id} drawable`);
      for (const td of cells(html).filter((c) => c['data-axis'])) {
        const c = g.components.find((x) => x.input_id === td['data-axis']);
        if (!c || td['data-item'] !== d.id || td['data-slot'] !== '0') { bad.push(`${d.id} ${td['data-axis']} missing`); continue; }
        if (!same(td['data-percentile'], c.percentile)) bad.push(`${d.id} ${c.input_id} percentile`);
        if (!same(td['data-value'], c.value)) bad.push(`${d.id} ${c.input_id} value`);
        if (td['data-status'] !== c.status) bad.push(`${d.id} ${c.input_id} status`);
        const want = [
          ...new Set(
            g.flags
              .filter((f) => f.input_id === c.input_id)
              .filter((f) => !(c.input_id === 'mk01_rel' && f.kind === 'caution'))
              .filter((f) => !(c.input_id === 'mk01_rel' && f.kind === 'partial_evidence' && mk01 && isCautionOnlyMk01Partial(mk01)))
              .map((f) => f.kind),
          ),
        ];
        if ((td['data-marks'] ?? '') !== want.join(' ')) bad.push(`${d.id} ${c.input_id} marks`);
        if (c.percentile === null) na++;
        n++;
      }
    }
    expect(bad).toEqual([]);
    expect({ cells: n, na }).toEqual({ cells: EXPECT.c6.cells, na: EXPECT.c6.na });
  });

  it('C6 grade radar (후보 비교): /grades in chip order, same percentiles as /grade per item', async () => {
    const all = await get<GradesResponse>('/grades');
    let n = 0;
    const bad: string[] = [];
    for (let g = 0; g < data.length; g += 4) {
      const group = data.slice(g, g + 4);
      const ids = group.map((d) => d.id);
      const html = renderToStaticMarkup(<GradeRadar {...toGradeRadar(all, { variant: 'compare', itemIds: ids })} />);
      for (const td of cells(html).filter((c) => c['data-axis'])) {
        const d = group.find((x) => x.id === td['data-item']);
        const c = d?.grade.data.components.find((x) => x.input_id === td['data-axis']);
        if (!d || !c) { bad.push(`${td['data-item']} ${td['data-axis']} missing`); continue; }
        if (td['data-slot'] !== String(ids.indexOf(d.id))) bad.push(`${d.id} slot`);
        if (!same(td['data-percentile'], c.percentile)) bad.push(`${d.id} ${c.input_id} percentile`);
        n++;
      }
    }
    expect(bad).toEqual([]);
    expect(n).toBe(EXPECT.c6.compareCells);
  });
});
