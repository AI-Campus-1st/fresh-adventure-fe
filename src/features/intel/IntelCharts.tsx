// Charts on 상품 인텔리전스 (DESIGN §14.3 6·7) from the chart components C1, C2, C3, C5 (fe #34, CHART_INTERFACE v0.2).
// Adapters turn API responses into props; their results are memoised here so a page re-render does not redraw the
// charts (fe #34 review). An adapter throws on a data error (e.g. two units for one variety); that chart then shows
// a message instead of breaking the whole page.
import { useMemo, type ReactNode } from 'react';
import {
  HEATMAP_NOTE,
  MonthlyPriceLine,
  MonthlyVolumeLine,
  PriceIndexHeatmap,
  SeasonalityCalendar,
  evidenceRowOf,
  missingRanges,
  sparseMonthlyPrice,
  toMonthlyPrice,
  toMonthlyVolume,
  toPriceIndexHeatmap,
  toSeasonalityCalendar,
  toSeasonalityShipping,
  type EvidenceResponse,
  type ItemApi,
  type ItemsResponse,
  type MarketMonthlyResponse,
  type MonthlyVolumeLineProps,
  type OnsetResponse,
  type PriceIndexMonthlyResponse,
  type PricesMonthlyResponse,
} from '../../components/charts';
import { InfoTitle } from '../../components/common/InfoTitle';
import type { Loaded } from '../../hooks/useApi';
import { MemoPin } from '../memo/MemoPin';

type Built<P> = { ok: true; props: P } | { ok: false; message: string } | null;

function build<P>(make: () => P): Built<P> {
  try {
    return { ok: true, props: make() };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

type SlotInfo = { label: string; content: ReactNode };

function Slot<P>({ title, info, loaded, built, children }: { title: string; info?: SlotInfo; loaded: Loaded<unknown>; built: Built<P>; children: (p: P) => ReactNode }) {
  let body: ReactNode;
  if (loaded.state === 'loading' || loaded.state === 'idle') body = <p className="muted small">불러오는 중…</p>;
  else if (loaded.state === 'error') body = <p className="load-error">{title}을(를) 불러오지 못했어요. ({loaded.message})</p>;
  else if (!built) body = null;
  else if (!built.ok) body = <p className="load-error">{title}을(를) 그리지 못했어요. ({built.message})</p>;
  else body = children(built.props);
  return (
    <div className="chart-block">
      <MemoPin label={title} />
      {info ? (
        <InfoTitle className="chart-block__title" title={title} label={info.label} info={info.content} />
      ) : (
        <h3 className="chart-block__title">{title}</h3>
      )}
      {body}
    </div>
  );
}

const body = <T,>(r: Loaded<T>): T | null => (r.state === 'ok' ? r.body : null);

/**
 * Both line charts use the price-index window (24 months, the same columns as the heatmap below), so the two lines
 * line up month by month (2026-12-11, 혜인). The adapter fills a month without a volume row with 0 ('거래 없음');
 * months after the last row are not "no trades" but "not loaded yet", so they become empty points with a footnote.
 */
export function volumeInWindow(resp: MarketMonthlyResponse, span: { from: string; to: string }, props: MonthlyVolumeLineProps): MonthlyVolumeLineProps {
  const last = resp.data.rows.reduce<string | null>((m, r) => (m === null || r.ym > m ? r.ym : m), null);
  if (last === null || last >= span.to) return props;
  const [series] = props.series;
  const points = series.points.map((p) => (p.ym > last ? { ym: p.ym, value: null, status: 'na' as const, naReason: '월별 자료 없음' } : p));
  // The trailing run after `last` is said once by the sentence below, so only gaps up to `last` are listed (fe #37 review).
  const footnotes = [...missingRanges(points.filter((p) => p.ym <= last)).map((r) => r.label), `월별 거래량 자료는 ${last}까지 들어와 있어요.`];
  return { ...props, series: [{ ...series, points }], footnotes };
}

interface Props {
  item: ItemApi | null;
  items: Loaded<ItemsResponse>;
  monthly: Loaded<MarketMonthlyResponse>;
  prices: Loaded<PricesMonthlyResponse>;
  index: Loaded<PriceIndexMonthlyResponse>;
  evidence: Loaded<EvidenceResponse>;
}

/**
 * 비즈니스 분석: monthly volume (C1), monthly price (C2), price-index heatmap with one row (C3).
 * volumeNaReason: BS01 `na_reason` when BS01 is `na` (건고추). C1 then shows the reason sentence instead of the line, no badge
 * (DESIGN §7 계산하지 않는 값, main #132):
 * the monthly volumes stay in the API as reference values, but screens do not show them (BUSINESS_ANALYTICS §3.6,
 * DESIGN §16 "마트에 남은 거래량 숫자도 보이지 않음"; main PR #127).
 */
export function BusinessCharts({
  item,
  monthly,
  prices,
  index,
  evidence,
  volumeNaReason = null,
}: Omit<Props, 'items'> & { volumeNaReason?: string | null }) {
  const ev = body(evidence);
  const mm = body(monthly);
  const pr = body(prices);
  const ix = body(index);

  const span = useMemo(() => {
    const rows = ix?.data.rows ?? [];
    return rows.length ? { from: rows[0]!.ym, to: rows[rows.length - 1]!.ym } : null;
  }, [ix]);

  const volume = useMemo(
    () =>
      mm && span
        ? build(() =>
            volumeInWindow(mm, span, toMonthlyVolume(mm, { testId: 'c1', period: span, ...(ev ? { evidence: evidenceRowOf(ev, 'bs01') } : {}) })),
          )
        : null,
    [mm, ev, span],
  );
  const price = useMemo(() => {
    if (!pr || !span) return null;
    const shippingMonths = item ? toSeasonalityShipping(item).months : undefined;
    const opts = { period: span, ...(shippingMonths ? { shippingMonths } : {}) };
    return build(() => {
      // DESIGN §7 자료가 띄엄띄엄인 차트 (fe #38, #43): when even all varieties together leave months without a price,
      // the adapter's sentence replaces the chart, in grey and without a badge.
      const sparse = sparseMonthlyPrice(pr, opts);
      if (sparse) return { sparse, charts: [] };
      return { sparse: null, charts: toMonthlyPrice(pr, { testId: 'c2', ...opts, ...(ev ? { evidence: evidenceRowOf(ev, 'bs02') } : {}) }) };
    });
  }, [pr, item, ev, span]);
  const heat = useMemo(
    () => (ix ? build(() => toPriceIndexHeatmap([ix], { testId: 'c3', ...(ev ? { evidence: evidenceRowOf(ev, 'bs02') } : {}) })) : null),
    [ix, ev],
  );

  return (
    <>
      {/* 캔버스 시안 Intel: 추이 그래프는 접어 두고, 계절성 달력·히트맵은 그대로 (강사님 피드백). */}
      <details className="intel-fold">
        <summary>추이 그래프 펼치기 · 월별 도매 거래량·가격</summary>
      {volumeNaReason !== null ? (
        <div className="chart-block" data-testid="c1-na">
          <h3 className="chart-block__title">월별 도매 거래량</h3>
          <p className="chart-block__note">{volumeNaReason}</p>
        </div>
      ) : (
        <Slot title="월별 도매 거래량" loaded={monthly} built={volume}>
          {(p) => <MonthlyVolumeLine {...p} />}
        </Slot>
      )}
      <Slot title="월별 도매 가격" loaded={prices} built={price}>
        {({ sparse, charts }) =>
          sparse ? (
            <p className="chart-block__note" data-testid="c2-sparse">
              {sparse.text}
            </p>
          ) : charts.length === 0 ? (
            <p className="muted small">가격 조사 자료가 없어요.</p>
          ) : (
            charts.map((p) => <MonthlyPriceLine key={p.testId ?? p.unitLabel} {...p} />)
          )
        }
      </Slot>
      </details>
      {/* How to read the heatmap folds behind the title ⓘ (DESIGN §6; data #81 A안: the chart exports HEATMAP_NOTE, the page shows it). */}
      <Slot title="월별 가격 지수" info={{ label: '설명 보기', content: HEATMAP_NOTE }} loaded={index} built={heat}>
        {(p) => <PriceIndexHeatmap {...p} />}
      </Slot>
    </>
  );
}

/**
 * 마케팅 분석: seasonality calendar (C5) with the MK02 interest-start row (`/onset`, be #22).
 * The calendar waits for `/onset` so the row does not pop in later. If `/onset` fails, the calendar is drawn without
 * the interest row (as before the API) and one line says so; shipping and price rows do not depend on it.
 */
/** 다가오는 명절 (음력이라 해마다 달라요). 고정 날짜라 서버 값이 아니어도 돼요. */
const HOLIDAYS = [
  { month: 2, label: '설', date: '2027-02-07' },
  { month: 9, label: '추석', date: '2027-09-15' },
];

export function SeasonCalendar({ item, items, index, onset }: Pick<Props, 'item' | 'items' | 'index'> & { onset: Loaded<OnsetResponse> }) {
  const it = body(items);
  const ix = body(index);
  // useApi keeps the previous item's body for one render after the item changes: use it only for the same item.
  const on = onset.state === 'ok' && item && onset.body.data.item_id === item.item_id ? onset.body : null;
  const onsetDone = on !== null || onset.state === 'error';
  const cal = useMemo(
    () =>
      it && ix && item && onsetDone
        ? build(() =>
            toSeasonalityCalendar(
              { item, itemsMeta: it.meta, priceIndex: ix, ...(on ? { onset: on.data, onsetMeta: on.meta } : {}) },
              { testId: 'c5' },
            ),
          )
        : null,
    [it, ix, item, on, onsetDone],
  );
  const loaded: Loaded<unknown> = index.state === 'ok' && !onsetDone ? { state: 'loading' } : index;
  return (
    <Slot title="계절성 달력" loaded={loaded} built={cal}>
      {(p) => (
        <>
          <SeasonalityCalendar {...p} holidays={HOLIDAYS} />
          <p className="muted small">명절은 다가오는 날짜예요(설 2027-02-07, 추석 2027-09-15). 날짜만 표시하고, 명절에 잘 팔린다는 뜻은 아니에요.</p>
          {onset.state === 'error' && <p className="muted small">관심 시작 줄을 불러오지 못했어요.</p>}
        </>
      )}
    </Slot>
  );
}
