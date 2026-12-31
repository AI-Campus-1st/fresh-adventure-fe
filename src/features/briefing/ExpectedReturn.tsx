// 시세로 계산한 마진율 (예시) under each item's lines (민지, 2026-12-31; name and basis 선진, fe #101): bought at the average wholesale price, sold at the average mart
// price, with the starting costs of 도입 검토. The server works it out (POST /v1/simulations net_margin_pct,
// the same basis as the target margin of 도입 검토); nothing is filled
// into 도입 검토. An example under market prices, not the MD's own prices: the assumption is always shown with it.
import { useEffect, useState } from 'react';
import { apiPost } from '../../services/api/client';
import type { Simulation, SimulationBody } from '../../services/api/simulationTypes';
import { costStart, pct } from '../review/labels';

/** Average KAMIS prices of the last 12 months, KRW per kg. */
export interface AvgPrice {
  wholesale: number;
  retail: number;
  /** Pieces in the KAMIS retail unit when `retail` is for pieces, not 1kg (무 "1개" = 1). */
  pieces?: number;
  /** Its unit word, '개' or '포기'. */
  unit?: string;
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

export type State = { state: 'none' | 'loading' | 'error' } | { state: 'ok'; sim: Pick<Simulation, 'net_margin_pct' | 'unit_breakdown'> };

const won = (v: number) => `${Math.abs(Math.round(v)).toLocaleString('ko-KR')}원`;

/** One number and one sentence; the prices behind it are in ReturnTable. An item sold by the piece shows its mart price
 * for the piece until the MD types a weight: the margin turns from gain to loss with it, so no weight is assumed. */
export function ExpectedReturnView({ s, price, name, weight = '', onWeight }: { s: State; price: AvgPrice | null; name: string; weight?: string; onWeight?: (w: string) => void }) {
  const byPiece = price?.pieces !== undefined;
  const u = s.state === 'ok' ? s.sim.unit_breakdown : null;
  const margin = s.state === 'ok' && u ? s.sim.net_margin_pct : null;
  const left = Math.round(u?.profit ?? 0);
  const [tone, word] = margin === null || left === 0 ? ['', ''] : left < 0 ? ['neg', '손해'] : ['pos', '이익'];
  let line = '가격 자료가 없어요.';
  if (margin !== null) line = word ? `1kg당 ${won(left)} ${word}` : '이익도 손해도 없어요';
  else if (s.state === 'loading') line = '계산 중…';
  else if (s.state === 'error') line = '마진율을 계산하지 못했어요.';
  else if (byPiece) line = `마트 평균 ${price.pieces}${price.unit ?? '개'} ${won(price.retail)}`;
  return (
    <div className={`brief-return ${tone}`}>
      <span>
        시세로 계산한 마진율 <em>(예시)</em>
      </span>
      {margin !== null && <b>{pct(margin)}</b>}
      <strong>{line}</strong>
      {/* Always there, so the three boxes line up. */}
      <small>
        {byPiece && (
          <label>
            1{price.unit ?? '개'} 무게
            <input inputMode="decimal" value={weight} placeholder="예: 1.5" aria-label={`${name} 1${price.unit ?? '개'} 무게 (kg)`} onChange={(e) => onWeight?.(e.target.value)} />
            kg{margin === null && s.state === 'none' ? '을 넣으면 계산해요' : ''}
          </label>
        )}
      </small>
    </div>
  );
}

export interface ReturnItem {
  id: string;
  name: string;
  price: AvgPrice | null;
  /** Weight of one piece in kg, typed by the MD. */
  weight?: string;
}

/** Each item's result from the server, asked once per price. */
export function useReturns(items: readonly ReturnItem[]): Record<string, State> {
  const [all, setAll] = useState<Record<string, State>>({});
  const key = JSON.stringify(
    items.flatMap((i) => {
      const p = i.price && perKg(i.price, i.weight ?? '');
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
    const p = i.price && perKg(i.price, i.weight ?? '');
    const u = s?.state === 'ok' ? s.sim.unit_breakdown : null;
    return p && u ? [{ ...i, p, assumed: i.price?.pieces === undefined ? undefined : `1${i.price.unit ?? '개'} ${i.weight?.trim()}kg일 때`, u }] : [];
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
