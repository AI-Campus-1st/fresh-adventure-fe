// 도입 검토 ②~⑤가 함께 쓰는 상태 (목업: 이 브라우저 localStorage에만). 서버 기록 API가 생기면 그쪽으로 옮겨요.
// 숫자 계산은 하지 않아요: 공급사별 마진·차이·손익분기는 POST /v1/simulations를 공급사마다 불러 받아요(useSims).
import { useEffect, useMemo, useState } from 'react';
import { apiGet, apiPost } from '../../services/api/client';
import { accountPrefix, refreshLogin, useAccount, useLogin } from '../auth/login';
import type { Simulation, SimulationBody, TargetPlan, TargetPlanBody } from '../../services/api/simulationTypes';
import { toAssumptions, type Draft } from './useSimulation';

export interface Pick {
  id: string;
  name: string;
  type: string;
  /** 등록 단가 (MD가 [이 등록 단가로 비교]를 눌러 가져온 값) 또는 직접 넣은 지난 단가. 모르면 null. */
  price: number | null;
  source: 'listed' | 'own';
  hasEmail: boolean;
  /** 12/31 혜인: 비교표 색 자리(0~3). 고른 순서로 비어 있는 가장 앞 자리를 받고, 다른 곳을 빼도 바뀌지 않아요. */
  slot?: number;
}

/** 12/31 혜인: 한 번에 비교하는 공급사는 최대 4곳 (후보 비교와 같게, 색 4개). */
export const MAX_PICKS = 4;

/** The color slot of a pick: its stored slot, or (older drafts) its place in the list. */
export const slotOf = (p: Pick, picks: Pick[]): number => p.slot ?? Math.max(0, picks.findIndex((x) => x.id === p.id)) % MAX_PICKS;

/** Add a pick with the first free color slot; returns the same list when it is already full. */
export function addPick(picks: Pick[], p: Pick): Pick[] {
  if (picks.length >= MAX_PICKS) return picks;
  const used = new Set(picks.map((x) => slotOf(x, picks)));
  const slot = [0, 1, 2, 3].find((i) => !used.has(i)) ?? 0;
  return [...picks, { ...p, slot }];
}

export interface Quote {
  price: number;
  moq: string;
  grade: string;
  ship: string;
  shelf: string;
  pack: string;
  promoShare: string;
  /** 12/31 혜인: 가격 조건(부가세·배송비 포함 여부 등). 예전 견적엔 없을 수 있어요. */
  terms?: string;
  via: string;
  on: string;
}

export interface Flow {
  picks: Pick[];
  requested: string[];
  quotes: Record<string, Quote>;
  /** ③ '조건 바꿔 보기': 어느 공급사 단가를 얼마로 바꿔 볼지. */
  /** 조건 바꿔 보기: 단가·물량 중 넣은 것만 바꿔서 한 열 더 계산해요. */
  alt: { id: string; price: string; qty?: string } | null;
  /** 자세히 보기로 연 공급사. */
  detail: string | null;
}

const EMPTY: Flow = { picks: [], requested: [], quotes: {}, alt: null, detail: null };
// 계정마다 따로예요(accountPrefix): 로그아웃하거나 다른 계정으로 바꾸면 앞 계정이 고른 공급사가 보이지 않아요.
const key = (id: string) => `${accountPrefix('fa.review.flow.')}${id}`;
const EVT = 'fa-flow';

function load(itemId: string): Flow {
  try {
    const raw = localStorage.getItem(key(itemId));
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<Flow>) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** 12/31 혜인: 훅 없이 읽기만 (기록 화면의 '견적 들어옴' 안내). */
export const loadFlowOf = (itemId: string): Flow => load(itemId);

export function useFlow(itemId: string) {
  const [flow, setFlow] = useState<Flow>(() => load(itemId));
  const loginId = useAccount().login_id; // 로그인·로그아웃하면 그 계정의 흐름으로 다시 읽어요
  useEffect(() => {
    setFlow(load(itemId));
    const on = () => setFlow(load(itemId));
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, [itemId, loginId]);
  const change = (fn: (f: Flow) => Flow) => {
    const next = fn(load(itemId));
    try {
      localStorage.setItem(key(itemId), JSON.stringify(next));
    } catch {
      /* storage blocked */
    }
    setFlow(next);
    window.dispatchEvent(new Event(EVT));
  };
  return [flow, change] as const;
}

/** 비교에 쓰는 단가: 견적이 오면 견적, 아니면 등록 단가·지난 단가. */
export const priceOf = (p: Pick, f: Flow): number | null => f.quotes[p.id]?.price ?? p.price;
export const sourceOf = (p: Pick, f: Flow): string =>
  f.quotes[p.id] ? '견적' : p.source === 'listed' ? '등록 단가' : '직접 입력 · 지난 단가';

export const adKey = (id: string) => `fa.review.promoAd.${id}`;

/**
 * ①의 목표 원가 한 장 (제안 API 목업). ②~⑤의 기준선.
 * 답은 보낸 요청과 같이 저장해요: 조건을 바꾸면 새 답이 올 때까지 `plan`은 null·`loading` true이고, 앞 답을 보여 주지 않아요.
 * 실패하면 `err`만 있고 앞 목표 원가도 지워요 (fe #94 리뷰, 민지 3번).
 */
export function usePlan(itemId: string, draft: Draft, promo: string, target: string) {
  const [got, setGot] = useState<{ body: string; plan: TargetPlan | null; err: string | null } | null>(null);
  const body = useMemo(() => {
    const n = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : null);
    let ad = '';
    try {
      ad = localStorage.getItem(adKey(itemId)) ?? '';
    } catch {
      /* none */
    }
    return JSON.stringify({ item_id: itemId, assumptions: toAssumptions(draft, null, target), promo_price: n(promo), promo_ad_cost: n(ad) });
  }, [itemId, draft, promo, target]);
  useEffect(() => {
    const ctrl = new AbortController();
    apiPost<TargetPlanBody>('/simulations/target-plan', JSON.parse(body), { signal: ctrl.signal })
      .then((b) => setGot({ body, plan: b.data, err: null }))
      .catch((e: unknown) => !ctrl.signal.aborted && setGot({ body, plan: null, err: e instanceof Error ? e.message : String(e) }));
    return () => ctrl.abort();
  }, [body]);
  const cur = got?.body === body ? got : null;
  return { plan: cur?.plan ?? null, err: cur?.err ?? null, loading: cur === null };
}

export interface SimAsk {
  key: string;
  price: number;
  /** 행사가로 팔 때 판매가 자리에 넣어요. */
  selling?: string | null;
  /** 조건 바꿔 보기의 물량. 없으면 ①의 물량. */
  qty?: string;
}

/**
 * 가격 조건에 배송비가 '별도·미포함'이면 true. 이때 서버 마진은 단가만으로 계산한 값이라, 화면은 충족 표시를 빼고
 * `SHIP_EXTRA_NOTE`를 붙여요 (fe #94 리뷰, 선진 1번: 12,000원/kg + 상자당 배송비 별도가 '충족'으로 보였어요).
 */
/**
 * 가격 조건에 배송비가 별도인지(fe #94 민지 01:24·선진 01:45 리뷰). 배송비 말마다 **그 뒤에 처음 나오는** 상태 말을 봐요:
 * 별도·미포함·불포함·착불이면 별도, 포함이면 아님. 상태 말이 없으면 애매하니 별도로 봐요(마진에 넣지 않았다고 알리는 쪽이 안전).
 * '배송비·포장비 별도', '배송비/포장비 별도', '배송비, 부가세 별도', '택배비 착불', '배송비 상자당 3,000원 별도' → 별도.
 * '배송비 포함 / 부가세 별도', '부가세 별도, 배송비 포함' → 아님.
 */
const SHIP_WORD = /배송비|배송료|택배비|택배료|운임|운송비|물류비/g;
// '무료'는 포함처럼 별도가 아니에요(12/31 혜인): '배송비 무료' → 아님. '배송비 별도, 3만 원 이상 무료'는 앞의 '별도'가 먼저라 별도.
// '포함 안 됨'·'포함되지 않음'은 미포함이에요(민지 리뷰 12/31 11:11 2번): 부정이 붙은 '포함'을 맨 '포함'보다 먼저 봐요.
const SHIP_STATE = /미포함|불포함|포함\s*(?:안|않|되지\s*않|하지\s*않|아님|X|x)|포함|무료|별도|착불/;
// '배송비 없음'은 별도가 아니에요(같은 리뷰). '없음'은 다른 조건에도 흔해서('반품 없음') 배송비 말 바로 뒤에 올 때만 봐요.
const SHIP_NONE = /^\s*[:은는이가]?\s*(?:없|0원)/;
// 그냥 '배송'은 '당일 배송', '무료배송'처럼 비용이 아닌 말에도 흔해서, 바로 뒤에 별도·착불 같은 말이 붙을 때만 별도로 봐요(선진 리뷰 12/31 4번).
const SHIP_BARE = /(?<!무료\s?)배송\s*(?:별도|미포함|불포함|착불|포함\s*(?:안|않|되지\s*않|하지\s*않|아님))/;
export const shipExtra = (terms?: string | null): boolean => {
  if (!terms) return false;
  if (SHIP_BARE.test(terms)) return true;
  for (const m of terms.matchAll(SHIP_WORD)) {
    const rest = terms.slice((m.index ?? 0) + m[0].length);
    if (SHIP_NONE.test(rest)) continue;
    const st = rest.match(SHIP_STATE)?.[0];
    if (st !== '포함' && st !== '무료') return true;
  }
  return false;
};
export const SHIP_EXTRA_NOTE = '배송비 별도 · 마진에 미반영';

/** 공급사 계산 결과. `sims`에는 지금 조건으로 받은 답만 있어요. */
export interface SimsState {
  sims: Record<string, Simulation>;
  /** 지금 조건으로 계산하지 못한 키. */
  failed: ReadonlySet<string>;
  /** 지금 조건의 답을 기다리는 중. */
  loading: boolean;
}

/** 칸 하나의 상태 글: 답이 있으면 null, 기다리면 '계산 중…', 실패하면 '계산하지 못했어요'. */
export const simWait = (st: SimsState, key: string): string | null =>
  st.sims[key] ? null : st.failed.has(key) ? '계산하지 못했어요' : '계산 중…';

/**
 * 공급사마다 서버 계산을 한 번씩 불러요. 값은 모두 서버 값이에요.
 * 답은 보낸 조건과 같이 저장해요: 조건(단가·물량·판매가·목표 마진)을 바꾸면 새 답이 올 때까지 앞 답을 보여 주지 않아요
 * (새 단가 옆에 앞 마진이 보이던 문제, fe #94 리뷰 민지 3번).
 */
export function useSims(itemId: string, draft: Draft, target: string, asks: SimAsk[]): SimsState {
  const [got, setGot] = useState<{ key: string; sims: Record<string, Simulation>; failed: string[] } | null>(null);
  const sig = JSON.stringify(asks);
  const reqKey = JSON.stringify([itemId, draft, target, sig]);
  useEffect(() => {
    const ctrl = new AbortController();
    const list = JSON.parse(sig) as SimAsk[];
    Promise.all(
      list.map((a) => {
        const d: Draft = {
          ...draft,
          purchase_price: { ...draft.purchase_price, value: String(a.price) },
          ...(a.qty ? { quantity: { ...draft.quantity, value: a.qty } } : {}),
        };
        return apiPost<SimulationBody>(
          '/simulations',
          { item_id: itemId, assumptions: toAssumptions(d, a.selling ?? null, target) },
          { signal: ctrl.signal },
        )
          .then((b) => [a.key, b.data] as const)
          .catch(() => a.key);
      }),
    ).then((rows) => {
      if (ctrl.signal.aborted) return;
      const sims: Record<string, Simulation> = {};
      const failed: string[] = [];
      for (const r of rows) {
        if (typeof r === 'string') failed.push(r);
        else sims[r[0]] = r[1];
      }
      setGot({ key: reqKey, sims, failed });
    });
    return () => ctrl.abort();
    // reqKey covers itemId, draft, target and sig.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reqKey]);
  const cur = got?.key === reqKey ? got : null;
  return useMemo(
    () => ({ sims: cur?.sims ?? {}, failed: new Set(cur?.failed ?? []), loading: cur === null }),
    [cur],
  );
}

export interface SupplierRow {
  supplier_id: string;
  supplier_name: string;
  supplier_type: string;
  has_email: boolean;
  last_listed_on: string;
  product: string | null;
  pack_kg: number | null;
  unit_price: number | null;
  /** 대표 단가를 올린 날. 최근 등록일보다 이를 수 있어요. */
  price_listed_on?: string | null;
  within: boolean | null;
  /** 아래 넷은 be #43에 없어요 (목업만). */
  region?: string;
  moq?: number | null;
  price_gap?: number | null;
  stale?: boolean;
}

/**
 * 공급사 목록 순서 (1/2 혜인, 12/31 멘토 피드백 '싼 가격부터' · 팀 구두 협의): 등록 단가 낮은 순, 단가 없는 곳은 맨 아래,
 * 같으면 서버 순서(최근 등록순) 그대로. ② 공급사 찾기와 상품 인텔리전스가 같이 써요. 추천 순위가 아니에요.
 */
export function byPrice<T extends { unit_price: number | null }>(rows: readonly T[]): T[] {
  return rows.slice().sort((a, b) => {
    if (a.unit_price === null || b.unit_price === null) return a.unit_price === null ? (b.unit_price === null ? 0 : 1) : -1;
    return a.unit_price - b.unit_price;
  });
}
export type SupplierSort = 'price' | 'recent';
/** 화면에서 고른 조건으로 목록을 추려요. 'recent'는 서버 순서(최근 등록순) 그대로예요. */
export function pickRows(rows: readonly SupplierRow[], o: { sort: SupplierSort; type: string; onlyWithin: boolean }): SupplierRow[] {
  const kept = rows.filter((r) => (!o.onlyWithin || r.within === true) && (o.type === '' || r.supplier_type === o.type));
  return o.sort === 'price' ? byPrice(kept) : kept;
}
/** 처음에 보여 주는 공급사 수. [더보기]를 누르면 전부 나와요. */
export const FIRST_ROWS = 10;
/** 앞에서부터 `limit`곳. 고른 공급사는 더 뒤에 있어도 보여 줘요: 숨으면 체크가 풀린 것처럼 보여요. */
export function firstRows<T>(rows: readonly T[], limit: number, picked: (r: T) => boolean): T[] {
  return rows.filter((r, i) => i < limit || picked(r));
}

/**
 * 초도 물량이 견적의 MOQ보다 적은지. MOQ는 견적 글 그대로라 '150kg', '최소 1톤'처럼 수가 하나이고 단위를 알 때만 견줘요.
 * '10kg 상자 20개', '20상자', 단위 없는 수, 빈칸은 null: 틀리게 알려 주지 않으려고 아무 말도 하지 않아요.
 */
export function belowMoq(moq: string | null | undefined, qty: string, unit: string): boolean | null {
  const nums = (moq ?? '').match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  const q = Number(qty);
  if (nums.length !== 1 || !qty.trim() || !Number.isFinite(q)) return null;
  const word = /\d\s*(kg|킬로|톤|t(?![a-z])|개|통)/i.exec(moq ?? '')?.[1]?.toLowerCase();
  const count = word === '개' || word === '통';
  if (!word || count !== (unit === '개')) return null;
  return q < Number(nums[0]!.replaceAll(',', '')) * (word === '톤' || word === 't' ? 1000 : 1);
}

export interface SupplierList {
  base_unit: 'kg' | 'count';
  max_price: number | null;
  supplier_count: number;
  priced_count: number;
  within_count: number | null;
  /** 로그인 전이면 true: 업체 수만 오고 `suppliers`는 비어 있어요(be #46). */
  locked?: boolean;
  /** 구분별 업체 수 (be #46, 로그인 전에도 와요). */
  type_counts?: Record<string, number>;
  suppliers: SupplierRow[];
}

/** 공급사 목록 출처 (DATA_SPEC 0.8 §4.7, fe #96 민지 12/31): 실제 데이터라 '예시 데이터'라고 적지 않아요. */
export const SUPPLIER_SOURCE = 'aT 온라인도매시장 상품정보 · 2025-07-31~2026-07-31 등록분';
/** 등록일에 해를 넣어요: 2025년 등록이 '9/24'로만 보이면 최근 등록처럼 읽혀요(fe #96 민지 4번). '2025.9.24' */
export const listedDay = (d: string): string => `${d.slice(0, 4)}.${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;
/** 업체 수와 구분별 수: 로그인 전에는 목록이 비어 있어서 서버가 주는 수(`supplier_count`·`type_counts`)를 써요(fe #96 민지 1번). */
export function supplierCounts(d: SupplierList | undefined): { count: number; byType: Array<[string, number]> } {
  if (!d) return { count: 0, byType: [] };
  const fromRows = d.suppliers.reduce<Record<string, number>>((a, r) => ((a[r.supplier_type] = (a[r.supplier_type] ?? 0) + 1), a), {});
  const types = d.type_counts ?? fromRows;
  return { count: d.supplier_count ?? d.suppliers.length, byType: Object.entries(types).filter(([, n]) => n > 0) };
}

export function useSuppliers(itemId: string, maxPrice: number | null) {
  const [list, setList] = useState<{ data: SupplierList; notes: string[] } | null>(null);
  const loggedIn = useLogin(); // 로그인·로그아웃하면 다시 불러요
  useEffect(() => {
    const ctrl = new AbortController();
    const q = maxPrice === null ? '' : `?max_price=${maxPrice}`;
    apiGet<{ data: SupplierList; meta: { notes: string[] } }>(`/items/${encodeURIComponent(itemId)}/suppliers${q}`, { signal: ctrl.signal })
      .then((b) => {
        setList({ data: b.data, notes: b.meta.notes });
        if (loggedIn && b.data.locked) void refreshLogin(); // 화면은 로그인인데 서버는 아니라고 하면(로그인 만료) 다시 물어요
      })
      .catch(() => !ctrl.signal.aborted && setList(null));
    return () => ctrl.abort();
  }, [itemId, maxPrice, loggedIn]);
  return list;
}

/**
 * 업체 메일을 열어 메일 앱에 넣어요. 주소는 화면에 미리 보여 주지 않아요.
 * `supplier_id`는 새 업체 파일을 적재하면 다시 매겨져서(API_SPEC 0.10 §3.6, main #208) 브라우저에 남긴 번호를 쓰지 않고,
 * 누를 때마다 지금 목록에서 이름으로 번호를 다시 찾아요. 같은 이름이 둘 이상이면 어느 곳인지 알 수 없어 열지 않아요.
 */
export async function openMail(itemId: string, supplierName: string, subject: string, text: string): Promise<string | null> {
  try {
    const list = await apiGet<{ data: SupplierList }>(`/items/${encodeURIComponent(itemId)}/suppliers`);
    if (list.data.locked) {
      void refreshLogin();
      return '로그인이 끝나서 메일을 열지 않았어요. 다시 로그인해 주세요.';
    }
    const same = list.data.suppliers.filter((r) => r.supplier_name === supplierName);
    if (same.length === 0) return '지금 공급사 목록에 이 이름이 없어서 메일을 열지 않았어요. ②에서 다시 골라 주세요.';
    if (same.length > 1) return '같은 이름의 공급사가 여럿이라 어느 곳인지 알 수 없어 메일을 열지 않았어요.';
    if (!same[0]!.has_email) return '메일 정보 없음';
    const b = await apiGet<{ data: { supplier_name: string; email: string } }>(`/suppliers/${encodeURIComponent(same[0]!.supplier_id)}/email`);
    if (b.data.supplier_name !== supplierName) return '목록의 공급사 이름과 메일 정보의 이름이 달라 열지 않았어요.';
    window.location.href = `mailto:${b.data.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** 견적 요청 글에서 단가·부가세·배송비 포함 여부와 함께 묻는 것(기획안 §4.9, fe #94 선진 리뷰 12/31). 우리 가격(목표 원가·행사가)은 먼저 알리지 않아요. */
export const ASK_TERMS = '품종 · 원산지 · MOQ · 등급·크기 · 수확일과 출고일 · 유통기한 · 포장 단위 · 견적 유효 기간';

/** 단가 모르는 곳에 보내는 기본 견적 요청 문구. 목표 원가는 넣지 않아요(기획안 4-9). 1/2 혜인: ②의 상자 대신 ③ 비교표의 단가 모름 열에서 보내요. */
export const basicAsk = (name: string, itemName: string, qty: string, u: string) =>
  `${name} · ${itemName} 견적을 부탁드립니다. 초도 물량 ${qty}입니다. 1${u} 단가와 부가세·배송비 포함 여부, ${ASK_TERMS}도 함께 알려 주세요.`;
