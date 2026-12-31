// 예상 수익률 under each item's lines (민지, 2026-12-31): bought at the average wholesale price, sold at the average mart
// price, with the starting costs of 도입 검토. The server works it out (POST /v1/simulations roi_pct); nothing is filled
// into 도입 검토. An example under market prices, not the MD's own prices: the assumption is always shown with it.
import { useEffect, useState } from 'react';
import { apiPost } from '../../services/api/client';
import type { Simulation, SimulationBody } from '../../services/api/simulationTypes';
import { signedPct } from '../intel/format';
import { costStart } from '../review/labels';

/** Average KAMIS prices of the last 12 months, KRW per kg. */
export interface AvgPrice {
  wholesale: number;
  retail: number;
  /** Pieces in the KAMIS retail unit when `retail` is for pieces, not 1kg (무 "1개" = 1). */
  pieces?: number;
  /** Weight of one piece in kg. An assumption, always shown as one. */
  weight?: string;
}

/** Everything is per 1kg. A price for pieces becomes per kg only with a weight (BUSINESS_ANALYTICS §5.5.1:
 * price ÷ (pieces × w)); null while the weight is empty or not valid (above 0, up to three decimals). */
export function perKg(p: AvgPrice, weight: string): AvgPrice | null {
  if (p.pieces === undefined) return p;
  const w = weight.trim();
  if (!/^\d+(\.\d{1,3})?$/.test(w) || Number(w) <= 0) return null;
  return { wholesale: p.wholesale, retail: Math.round(p.retail / (p.pieces * Number(w))) };
}

const COSTS = ['commission_pct', 'shipping_cost', 'packaging_cost', 'units_per_box'] as const;
/** Whole boxes, so the parcel cost is not rounded; without a fixed cost the return is the same for any number. */
const BOXES = 100;

export function returnRequest(itemId: string, p: AvgPrice) {
  const n = (value: number) => ({ value });
  return {
    item_id: itemId,
    assumptions: {
      selling_price: n(p.retail),
      purchase_price: n(p.wholesale),
      quantity: n(Number(costStart('units_per_box', itemId)) * BOXES),
      ...Object.fromEntries(COSTS.map((k) => [k, n(Number(costStart(k, itemId)))])),
    },
  };
}

export type State = { state: 'none' | 'loading' | 'error' } | { state: 'ok'; sim: Pick<Simulation, 'roi_pct' | 'unit_breakdown'> };

const won = (v: number) => `${Math.abs(Math.round(v)).toLocaleString('ko-KR')}원`;

/** One number and one sentence; the prices behind it are in ReturnTable. */
export function ExpectedReturnView({ s, assumed }: { s: State; assumed?: string }) {
  const u = s.state === 'ok' ? s.sim.unit_breakdown : null;
  if (s.state !== 'ok' || s.sim.roi_pct === null || !u) {
    return <div className="brief-return">{s.state === 'loading' ? '계산 중…' : s.state === 'error' ? '수익률을 계산하지 못했어요.' : '가격 자료가 없어요.'}</div>;
  }
  const left = Math.round(u.profit);
  const [tone, word] = left < 0 ? ['neg', '손해'] : left > 0 ? ['pos', '이익'] : ['even', ''];
  return (
    <div className={`brief-return ${tone}`}>
      <span>예상 수익률</span>
      <b>{signedPct(s.sim.roi_pct)}</b>
      <strong>{word ? `1kg당 ${won(left)} ${word}` : '이익도 손해도 없어요'}</strong>
      {/* Empty without an assumption, but always there, so the three boxes line up. */}
      <small>{assumed}</small>
    </div>
  );
}

export interface ReturnItem {
  id: string;
  name: string;
  price: AvgPrice | null;
}

export const assumedText = (p: AvgPrice | null) => (p?.pieces !== undefined && p.weight ? `1개 ${p.weight}kg으로 가정` : undefined);

/** Each item's result from the server, asked once per price. */
export function useReturns(items: readonly ReturnItem[]): Record<string, State> {
  const [all, setAll] = useState<Record<string, State>>({});
  const key = JSON.stringify(
    items.flatMap((i) => {
      const p = i.price && perKg(i.price, i.price.weight ?? '');
      return p ? [[i.id, returnRequest(i.id, p)]] : [];
    }),
  );
  useEffect(() => {
    const ctrl = new AbortController();
    const requests = JSON.parse(key) as [string, unknown][];
    setAll(Object.fromEntries(requests.map(([id]) => [id, { state: 'loading' }])));
    for (const [id, body] of requests) {
      const put = (s: State) => {
        if (!ctrl.signal.aborted) setAll((old) => ({ ...old, [id]: s }));
      };
      apiPost<SimulationBody>('/simulations', body, { signal: ctrl.signal })
        .then((b) => put({ state: 'ok', sim: b.data }))
        .catch(() => put({ state: 'error' }));
    }
    return () => ctrl.abort();
  }, [key]);
  return all;
}

export function ReturnTable({ items, results }: { items: readonly ReturnItem[]; results: Readonly<Record<string, State>> }) {
  const rows = items.flatMap((i) => {
    const s = results[i.id];
    const p = i.price && perKg(i.price, i.price.weight ?? '');
    const u = s?.state === 'ok' ? s.sim.unit_breakdown : null;
    return p && u ? [{ ...i, p, assumed: assumedText(i.price), u }] : [];
  });
  if (rows.length === 0) return null;
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">1kg 기준</th>
          <th scope="col">판매가 (마트 평균)</th>
          <th scope="col">매입가 (도매 평균)</th>
          <th scope="col">수수료·배송·포장</th>
          <th scope="col">남는 돈</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ id, name, p, assumed, u }) => (
          <tr key={id}>
            <th scope="row">
              {name}
              {assumed ? ` (${assumed})` : ''}
            </th>
            <td>{won(p.retail)}</td>
            <td>{won(p.wholesale)}</td>
            <td>{won(u.commission + (u.delivery ?? 0))}</td>
            <td>
              {u.profit < 0 ? '−' : ''}
              {won(u.profit)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
