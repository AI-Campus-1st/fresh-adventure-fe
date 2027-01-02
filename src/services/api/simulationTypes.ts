// POST /v1/simulations (BS03 도입 시뮬레이션). Shapes follow the backend: fresh-adventure-be app/schemas/simulation.py
// (BUSINESS_ANALYTICS v0.14 §5.8, API_SPEC §3.1; field names posted on fe #30, 2026-12-16; costs r·S·G·B on fe #61 and
// be #33, 2026-12-21).
// Every amount and ratio comes from the server; the screen only formats them (CLAUDE.md, fe #30).
import type { ApiEnvelope, ApiStatus, ApiUnits } from '../../components/charts/apiTypes';

/** P, C, Q, F: the inputs 확인할 점 P1 and P7 judge, each with a source and a checked date on screen. */
export type InputName = 'selling_price' | 'purchase_price' | 'quantity' | 'fixed_cost';
export const INPUT_NAMES: readonly InputName[] = ['selling_price', 'purchase_price', 'quantity', 'fixed_cost'];

/** r, S, G, B (BUSINESS_ANALYTICS v0.14 §5.1): optional costs that start from starting values on screen. */
export type CostName = 'commission_pct' | 'shipping_cost' | 'packaging_cost' | 'units_per_box';
export const COST_NAMES: readonly CostName[] = ['commission_pct', 'shipping_cost', 'packaging_cost', 'units_per_box'];

/** Every assumption the request carries. */
export type AssumptionName = InputName | CostName;
export const ASSUMPTION_NAMES: readonly AssumptionName[] = [...INPUT_NAMES, ...COST_NAMES];

/** Source code for "내 추정" (fe #30, 2026-12-16). Other sources are sent as the text the MD chose. */
export const OWN_ESTIMATE = 'own_estimate';

export interface AssumptionIn {
  /** Integer as entered (commission_pct: up to one decimal); null when empty. Text the server cannot read is sent as
   *  is and comes back as a 422. */
  value: number | string | null;
  source: string | null;
  /** YYYY-MM-DD (Korean time); not in the future. */
  checked_on: string | null;
}

export type Assumptions = Record<AssumptionName, AssumptionIn>;

/**
 * m (BUSINESS_ANALYTICS v0.19 §5.2.1, be #41): target margin rate after all costs, 0 ≤ m < 100, one decimal. A goal the
 * MD sets, so a bare value with no source or date; empty (null) leaves `target_margin` out of the answer.
 */
export type AssumptionsWithTarget = Assumptions & { target_margin_pct?: number | string | null };

export interface SimulationRequest {
  item_id: string;
  assumptions: AssumptionsWithTarget;
}

/** §5.2.1 목표 원가와 한도 (be #41). A value that does not exist is null; its sentence is in `notes`. */
export interface TargetMargin {
  status: ApiStatus;
  na_reason: string | null;
  /** 목표 원가: the highest purchase price for the target margin; the only value when 매입가 is empty. */
  max_purchase_price: number | null;
  /** Entered purchase price − max_purchase_price. */
  purchase_price_gap: number | null;
  /** Lowest selling price for the target margin. */
  min_selling_price: number | null;
  discount_limit_pct: number | null;
  break_even_discount_limit_pct: number | null;
  ad_limit: number | null;
  ad_limit_pct: number | null;
  ad_shortfall: number | null;
  ad_shortfall_pct: number | null;
}

export interface HistoryMonth {
  ym: string;
  /** KRW per base unit. */
  price: number;
  /** The wholesale price against the entered purchase price, judged by the server before rounding. */
  compare: 'lower' | 'equal' | 'higher';
}

/** §5.5.2 KAMIS 도매가 24개월 비교 (be #41). Months without a price are left out, never filled in. */
export interface KamisHistory {
  status: ApiStatus;
  na_reason: string | null;
  from_ym: string;
  to_ym: string;
  months_with_price: number;
  months_lower: number;
  months_equal: number;
  months_higher: number;
  min_price: number | null;
  min_ym: string | null;
  max_price: number | null;
  max_ym: string | null;
  mixed_varieties: boolean;
  rows: HistoryMonth[];
}

export interface Scenario {
  purchase_price: number;
  /** Before fixed cost. */
  margin_pct: number;
  /** After all costs: the one screens show. */
  net_margin_pct: number;
  /** null when one unit sold brings in nothing after commission and delivery (§5.9 C6). */
  break_even_qty: number | null;
  break_even_rate_pct: number | null;
  /** Profit if the whole quantity is sold at this purchase price (negative for a loss); null only in results saved
   * before BS03-0.3. */
  profit?: number | null;
}

/** One base unit's selling price by where it goes, whole KRW (rounded parts can differ by 1 KRW in total). */
export interface UnitBreakdown {
  purchase: number;
  commission: number;
  /** Shipping and packaging per unit: (S + G) ÷ B. */
  delivery: number;
  fixed: number;
  /** Negative for a loss. */
  profit: number;
}

/** §5.6 매입가 변동. When `status` is "na" only `na_reason` is shown, no rows. */
export interface CostRange {
  status: ApiStatus;
  na_reason: string | null;
  low: Scenario | null;
  high: Scenario | null;
  caution: boolean;
  caution_reason: string | null;
}

export type ReviewPointId = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6' | 'P7';

export interface ReviewPoint {
  id: ReviewPointId;
  /** P1 (내 추정) and P7 (확인 30일 경과) name the inputs; empty for the others. */
  inputs: InputName[];
}

export type NoteKey =
  | 'whole'
  | 'all_sold'
  | 'margin'
  | 'net_margin'
  | 'not_included'
  | 'break_even'
  | 'break_even_price'
  | 'delivery_missing'
  | 'order'
  | 'market_price'
  | 'cost_range'
  | 'retail_price'
  | 'retail_piece_unit'
  | 'retail_per_kg'
  | 'retail_garlic'
  | 'target_cost'
  | 'target_gap'
  | 'target_discount'
  | 'target_discount_no_loss'
  | 'target_ad'
  | 'target_limits'
  | 'target_not_advice'
  | 'kamis_history_result'
  | 'kamis_history_range'
  | 'kamis_history'
  | 'kamis_history_mixed';

export interface SimNote {
  key: NoteKey;
  text: string;
}

/**
 * 판매가 참고값 (main issue #164, KAMIS 유통업체 소매가격). **Not served yet**: names agreed in BUSINESS_ANALYTICS
 * v0.13 §5.8 (main #169, 김한승); be adds them with API_SPEC §3.1 (12/28–12/29). Kept optional so the screen shows
 * 준비 중 until the backend sends them.
 * Shown beside the selling-price input as a reference; never fills the input (CLAUDE.md, PTS §11.2).
 */
export interface RetailReference {
  kamis_retail_reference_price?: number | null;
  /** "kg" for g·kg items; the KAMIS unit for 수박 and the seven piece or head items (for example "1개", "1포기", "10개"). */
  kamis_retail_reference_unit?: string | null;
  kamis_retail_reference_ym?: string | null;
  /** Per kg from the weight the MD entered, for the seven piece or head items (BUSINESS_ANALYTICS v0.15 §5.5.1); null when not calculated. */
  kamis_retail_reference_price_per_kg?: number | null;
}

export interface Simulation extends RetailReference {
  item_id: string;
  item_name_ko: string;
  item_name_en: string;
  item_group: 'Fruit' | 'Vegetable';
  status: ApiStatus;
  na_reason: string | null;
  formula_version: string;
  /** "count" for 수박 (per piece), "kg" otherwise. */
  base_unit: 'kg' | 'count';
  assumptions: Assumptions;
  /** false: show "고정비 미반영". */
  fixed_cost_entered: boolean;
  revenue: number | null;
  order_amount: number | null;
  profit: number | null;
  /** Margin rate before fixed cost, shown only inside the margin explanation. */
  margin_pct: number | null;
  /** Margin rate after all costs (profit ÷ revenue): the one screens show. */
  net_margin_pct: number | null;
  roi_pct: number | null;
  /** These three are null with status "available" when one unit sold brings in nothing after costs (§5.9 C6). */
  break_even_rate_pct: number | null;
  break_even_qty: number | null;
  break_even_qty_exact: number | null;
  /** Lowest whole-KRW selling price without a loss if the whole quantity is sold. */
  break_even_price: number | null;
  unit_breakdown: UnitBreakdown | null;
  /** Required inputs that are empty; set when status is "na" because of them. */
  missing_inputs: InputName[];
  /** §5.4 points that apply, in display order. */
  review_points: ReviewPoint[];
  /** false: the sourcing grade is not served yet, so P6 is not judged. */
  grade_checked: boolean;
  /** K (§5.5): KRW per base unit in `kamis_reference_ym`; null shows "-". */
  kamis_reference_price: number | null;
  kamis_reference_ym: string | null;
  /** (C − K) ÷ K in %, signed, one decimal; null when K is null. */
  kamis_diff_pct: number | null;
  cost_range: CostRange | null;
  /** null when the target margin is empty. */
  target_margin?: TargetMargin | null;
  /** null when status is na or there is no KAMIS data. */
  kamis_history?: KamisHistory | null;
  units: ApiUnits;
  /** §5.7 fixed sentences, keyed by where they belong on the screen. */
  notes: SimNote[];
}

export type SimulationBody = ApiEnvelope<Simulation>;

/**
 * ① 목표 원가 한 장 (제안 API `POST /v1/simulations/target-plan`, be에 아직 없음 — 목업에서만 응답).
 * 정가와 행사가의 목표 원가·손익분기 매입가, 정가 목표 원가 기준 KAMIS 24개월 비교. 모든 숫자는 서버 값이에요.
 */
export interface TargetPlanPrice {
  selling_price: number;
  status: ApiStatus;
  na_reason: string | null;
  max_purchase_price: number | null;
  /** 목표 마진 0%의 목표 원가: 이보다 비싸게 사면 팔수록 손해. */
  break_even_purchase_price: number | null;
  ad_cost?: number | null;
}
export interface TargetPlan {
  item_id: string;
  item_name_ko?: string;
  base_unit?: 'kg' | 'count';
  status: ApiStatus;
  na_reason: string | null;
  target_margin_pct?: number;
  regular: TargetPlanPrice | null;
  promo: TargetPlanPrice | null;
  /** 정가 목표 원가 − 행사 목표 원가 (서버 값). */
  promo_gap: number | null;
  market: KamisHistory | null;
  retail_reference?: { price: number; ym: string | null; unit: string | null; per_kg: number | null } | null;
  /** 시장 요약 (목업 전용 · be에 없음): 판매가·목표 마진 없이도 내려와요. */
  overview?: MarketOverview | null;
  notes: SimNote[];
}
export interface MarketOverview {
  wholesale_latest: { price: number; ym: string | null } | null;
  wholesale_range: {
    from_ym: string;
    to_ym: string;
    months_with_price: number;
    min_price: number | null;
    min_ym: string | null;
    max_price: number | null;
    max_ym: string | null;
    last_ym: string | null;
  } | null;
  retail: { price: number; ym: string | null; unit: string | null; per_kg: number | null } | null;
  /** be #53 (요청 중): 카드에 쓴 달, KAMIS 전체 최신 달, 고를 수 있는 달(최근 24개월 중 도매가가 있는 달). 없으면 달 고르기를 숨겨요. */
  ym?: string | null;
  latest_ym?: string | null;
  months?: string[];
}
export type TargetPlanBody = ApiEnvelope<TargetPlan>;
