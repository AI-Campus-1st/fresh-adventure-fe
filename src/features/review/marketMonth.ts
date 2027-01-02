// ① 시세 참고의 기준 달과 판매가 시작값 (1/1 혜인, 12/31 팀 대면 동의 · be #53).
// 숫자는 서버 값(target-plan `overview`)을 그대로 써요. 화면은 단위가 같은지만 보고 새로 계산하지 않아요.
import type { MarketOverview } from '../../services/api/simulationTypes';

/** '2026-08' → '2026년 8월' (지난해 달도 고를 수 있어서 연도까지, be #53 선진 2번). */
export function ymLabel(ym: string | null | undefined): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return '최신 달';
  return `${ym.slice(0, 4)}년 ${Number(ym.slice(5))}월`;
}

/**
 * 판매가 시작값: 그 달 KAMIS 대형마트 판매가가 화면 기준 단위(1kg·1개)와 같은 단위일 때만 반올림해서 써요.
 * '1개' 가격인 kg 품목(무·사과 등)은 무게를 모르면 바꿀 수 없어서 비워 둬요(#61, fe #98 무게 칸).
 */
export function startPrice(o: MarketOverview | null, baseUnit: 'kg' | 'count', markup: number | null = null): number | null {
  const r = o?.retail;
  if (r && Number.isFinite(r.price) && r.price > 0) {
    const ok = baseUnit === 'kg' ? r.unit === null || r.unit === 'kg' || r.unit === '1kg' : r.unit === '1개' || r.unit === '개';
    if (ok) return Math.round(r.price);
  }
  // 대형마트 가격이 개·포기 단위인 7개 품목: 기준 달 도매가 × 유통실태 소매 마크업 (1/1 혜인).
  const w = o?.wholesale_latest?.price;
  if (baseUnit === 'kg' && markup !== null && w != null && Number.isFinite(w) && w > 0) return Math.round(w * markup);
  return null;
}

/**
 * 시세 참고 아래 한 줄 (1/1 혜인: 짧게). 카드 달이 KAMIS 최신 달일 때는 없어요.
 * 문구는 BUSINESS_ANALYTICS 0.22 §5.7 (main #213, 1/2 혜인 리뷰에서 화면을 문서에 맞추기로).
 * - 최신 달에 도매가가 없을 때: "{year}년 {month}월 기준 · {latest_month}월은 KAMIS 도매 조사 가격이 없어요."
 * - 최신 달에 도매가가 있는데 MD가 옛 달을 골랐을 때: "{year}년 {month}월 기준이에요. 가장 최근 달은 {latest}이에요."
 * 고를 수 있는 달(`months`)이 없으면 MD가 골랐는지로 나눠요.
 */
export function monthNote(o: MarketOverview | null, picked: boolean): string | null {
  if (!o?.ym || !o.latest_ym || o.ym === o.latest_ym) return null;
  const latestHasPrice = o.months ? o.months.includes(o.latest_ym) : picked;
  if (latestHasPrice) return `${ymLabel(o.ym)} 기준이에요. 가장 최근 달은 ${ymLabel(o.latest_ym)}이에요.`;
  return `${ymLabel(o.ym)} 기준 · ${Number(o.latest_ym.slice(5))}월은 KAMIS 도매 조사 가격이 없어요.`;
}

/**
 * 새 시세(품목을 열었을 때나 달을 바꿨을 때)가 오면 판매가를 어떻게 할지.
 * - 판매가가 비었으면 시작값으로 채워요.
 * - 판매가가 아직 시작값이고 MD가 이 화면에서 한 칸도 안 건드렸으면 새 달 시작값으로 바꿔요.
 * - MD가 한 칸이라도 건드렸거나 판매가가 MD 값이면, 달을 바꿨을 때만 안내문 + [그 달 시세로 바꾸기]를 보여요(값은 그대로).
 */
export function monthAction(a: { price: number | null; selling: { value: string; start?: boolean }; touched: boolean; monthChanged: boolean }): 'fill' | 'notice' | 'none' {
  if (a.price === null) return 'none';
  if (a.selling.value.trim() === '') return 'fill';
  if (a.selling.value === String(a.price)) return 'none';
  if (a.selling.start && !a.touched) return 'fill';
  return a.monthChanged ? 'notice' : 'none';
}

/** 사이드 패널의 '판매가 추천'이 쓰는 그 품목의 지금 시세 (① 목표 원가가 받은 값 그대로, 품목별로 하나). */
export interface MarketHint {
  /** 판매가 시작값(단위가 맞을 때만), 없으면 null. */
  price: number | null;
  /** KAMIS 도매가(기준 달, 기본 단위당). 매입가 참고값으로만 써요. */
  wholesale: number | null;
  /** '2026년 8월' */
  month: string;
}
const hints = new Map<string, MarketHint>();
export const setMarketHint = (itemId: string, h: MarketHint) => void hints.set(itemId, h);
export const marketHint = (itemId: string): MarketHint | null => hints.get(itemId) ?? null;
