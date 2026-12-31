// 거래 성장·관심 우위 as lines (민지, 2026-12-31): every item side by side on one scale, each with two lines,
// wholesale volume growth and interest compared with other items. Each point is that month's indicator value, so the last point is the
// card's number. Values as delivered.
import { type KeyboardEvent, type PointerEvent, useMemo, useState } from 'react';
import { EChart } from '../../components/charts/EChart';
import type { ChartOption } from '../../components/charts/options';
import type { GrowthSignal } from '../../services/api/briefingTypes';
import { signedPct } from '../intel/format';
import { type AvgPrice, ExpectedReturnView, ReturnTable, useReturns } from './ExpectedReturn';

export interface TrendPoint {
  ym: string;
  /** BS01: 12-month wholesale volume against the 12 months before. */
  trade: number;
  /** MK01: 3-month interest against a year earlier, compared with the other items. */
  interest: number;
}

// Colours of the 품목 추천 카드 명세 (민지, 2026-12-31). Red and green are only for loss and gain.
const COLOR = { trade: '#FA8EE5', interest: '#2563EB', grid: '#EDF1F5', zero: '#94A3B8', axis: '#64748B' } as const;
const HEIGHT = 190;
const STEP = 40;
/** The scale of every card, wider only when a value does not fit. */
const LIMIT = 80;
const GRID = { left: 42, right: 6, top: 8, bottom: 22 } as const;
const monthText = (ym: string) => `${ym.slice(2, 4)}년 ${Number(ym.slice(5))}월`;

/** The last point must be the card's number; otherwise the line is from other data and is not drawn. */
export function matchesCard(points: readonly TrendPoint[] | undefined, item: GrowthSignal['items'][number]): points is TrendPoint[] {
  const last = points?.[points.length - 1];
  return !!last && Math.abs(last.trade - item.market_growth_pct) < 0.11 && Math.abs(last.interest - item.rel_interest_growth_pct) < 0.11;
}

/** One scale for all items: −80% to +80%, in steps of 40%. */
export function sharedScale(all: readonly (readonly TrendPoint[])[]): { min: number; max: number } {
  const v = all.flatMap((points) => points.flatMap((p) => [p.trade, p.interest]));
  return { min: Math.floor(Math.min(-LIMIT, ...v) / STEP) * STEP, max: Math.ceil(Math.max(LIMIT, ...v) / STEP) * STEP };
}

/** `shown`: the month with the dots. */
export function trendOption(points: readonly TrendPoint[], scale: { min: number; max: number }, shown: number): ChartOption {
  const line = (key: 'trade' | 'interest', name: string) => ({
    type: 'line' as const,
    name,
    silent: true,
    data: points.map((p, n) => ({ value: p[key], symbol: n === shown ? 'circle' : 'none', symbolSize: 7 })),
    showSymbol: true,
    showAllSymbol: true,
    smooth: false,
    lineStyle: { width: 2, color: COLOR[key] },
    itemStyle: { color: COLOR[key] },
    ...(key === 'interest' ? { areaStyle: { color: COLOR.interest, opacity: 0.08 } } : {}),
  });
  return {
    grid: GRID,
    legend: { show: false },
    tooltip: { show: false },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: points.map((p) => monthText(p.ym)),
      axisLine: { show: false },
      axisLabel: { interval: points.length - 2, fontSize: 11, color: COLOR.axis, alignMinLabel: 'left', alignMaxLabel: 'right' },
    },
    yAxis: {
      type: 'value',
      ...scale,
      interval: STEP,
      axisLabel: { fontSize: 11, color: COLOR.axis, formatter: (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}%` },
      splitLine: { lineStyle: { color: COLOR.grid } },
    },
    series: [
      { type: 'line' as const, name: '0', data: points.map(() => 0), silent: true, showSymbol: false, lineStyle: { width: 1, color: COLOR.zero } },
      line('trade', '거래'),
      line('interest', '관심'),
    ],
  };
}

/** The month nearest to a position in the chart box. */
export function monthAt(x: number, width: number, count: number): number {
  const n = Math.round(((x - GRID.left) / (width - GRID.left - GRID.right)) * (count - 1));
  return Math.min(count - 1, Math.max(0, n));
}

/** The month an arrow key goes to; null for Escape (back to the latest) and undefined for other keys. */
export function monthByKey(key: string, now: number, count: number): number | null | undefined {
  const last = count - 1;
  if (key === 'ArrowLeft' || key === 'ArrowDown') return Math.max(0, now - 1);
  if (key === 'ArrowRight' || key === 'ArrowUp') return Math.min(last, now + 1);
  if (key === 'Home') return 0;
  if (key === 'End') return last;
  return key === 'Escape' ? null : undefined;
}

function ItemLines({ name, points, scale }: { name: string; points: readonly TrendPoint[]; scale: { min: number; max: number } }) {
  const last = points.length - 1;
  const [picked, setPicked] = useState<number | null>(null);
  const shown = Math.min(picked ?? last, last);
  const option = useMemo(() => trendOption(points, scale, shown), [points, scale, shown]);
  const p = points[shown]!;
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setPicked(monthAt(e.clientX - box.left, box.width, points.length));
  };
  const key = (e: KeyboardEvent) => {
    const to = monthByKey(e.key, shown, points.length);
    if (to === undefined) return;
    e.preventDefault();
    setPicked(to);
  };
  return (
    <div className="brief-trend__item">
      <div className="brief-trend__head">
        <p>{name}</p>
        <time dateTime={p.ym}>{monthText(p.ym)}</time>
      </div>
      <dl>
        {(['interest', 'trade'] as const).map((k) => (
          <div key={k}>
            <dt>
              <i style={{ background: COLOR[k] }} />
              {k === 'interest' ? '관심' : '거래'}
            </dt>
            <dd>{signedPct(p[k])}</dd>
          </div>
        ))}
      </dl>
      <div
        className="brief-trend__plot"
        role="slider"
        tabIndex={0}
        aria-label={`${name} 그래프의 달`}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={shown}
        aria-valuetext={`${monthText(p.ym)}, 관심 ${signedPct(p.interest)}, 거래 ${signedPct(p.trade)}`}
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={() => setPicked(null)}
        onPointerCancel={() => setPicked(null)}
        onKeyDown={key}
        onBlur={() => setPicked(null)}
      >
        <EChart option={option} height={HEIGHT} />
        {picked !== null ? (
          <span
            className="brief-trend__cursor"
            style={{ left: `calc(${GRID.left}px + (100% - ${GRID.left + GRID.right}px) * ${shown / Math.max(1, last)})`, top: GRID.top, bottom: GRID.bottom }}
          />
        ) : null}
      </div>
    </div>
  );
}

export function GrowthInterestTrend({
  summary,
  s,
  trend,
  price,
}: {
  /** The briefing sentence as the server gives it. */
  summary: string;
  s: GrowthSignal;
  trend: Readonly<Record<string, TrendPoint[]>>;
  price: Readonly<Record<string, AvgPrice | null>>;
}) {
  const items = useMemo(
    () =>
      s.items.flatMap((i) => {
        const points = trend[i.item_id];
        return matchesCard(points, i) ? [{ id: i.item_id, name: i.item_name_ko, points }] : [];
      }),
    [s.items, trend],
  );
  const scale = useMemo(() => sharedScale(items.map((i) => i.points)), [items]);
  const [weights, setWeights] = useState<Record<string, string>>({}); // kept only while the page is open
  const priced = items.map((i) => ({ id: i.id, name: i.name, price: price[i.id] ?? null, weight: weights[i.id] }));
  const results = useReturns(priced);
  if (items.length === 0) return null;
  return (
    <figure className="brief-trend" aria-label="품목별 거래와 관심의 1년 흐름">
      <p className="brief-charts__title">
        <b>{summary}</b>
      </p>
      <div className="brief-trend__items">
        {items.map((i) => (
          <div key={i.id} className="brief-trend__col">
            <ItemLines name={i.name} points={i.points} scale={scale} />
            <ExpectedReturnView
              s={results[i.id] ?? { state: 'none' }}
              price={price[i.id] ?? null}
              name={i.name}
              weight={weights[i.id]}
              onWeight={(w) => setWeights((old) => ({ ...old, [i.id]: w }))}
            />
          </div>
        ))}
      </div>
      <figcaption>
        최근 12개월 도매 평균가에 사서 마트 평균가에 판다고 가정했어요. 실제 매입가와 판매가는 달라요.
        <details>
          <summary>가격과 계산 기준 보기</summary>
          <div>
            <ReturnTable items={priced} results={results} />
          </div>
          <ul>
            <li>거래: 최근 12개월 거래량을 1년 전과 비교해요. 0%보다 위면 늘었어요.</li>
            <li>관심: 최근 3개월 관심을 1년 전, 다른 품목과 비교해요. 0%보다 위면 다른 품목보다 앞서요.</li>
            <li>마진율: 판매가에서 비용을 빼고 남는 돈의 비율이에요. 1kg 기준이고, 수수료 10%, 10kg 상자에 배송·포장비 7,400원으로 계산해요.</li>
            <li>광고비·폐기·반품·부가세는 빠져 있어요.</li>
            <li>출처: aT 공영도매시장 정산정보, 네이버 데이터랩, KAMIS</li>
          </ul>
        </details>
      </figcaption>
    </figure>
  );
}
