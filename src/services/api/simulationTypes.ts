// POST /v1/simulations (BS03 도입 시뮬레이션). Shapes follow the backend: fresh-adventure-be app/schemas/simulation.py
// (BUSINESS_ANALYTICS v0.12 §5.8, API_SPEC v0.3 §3.1; field names posted on fe #30, 2026-12-16).
// Every amount and ratio comes from the server; the screen only formats them (CLAUDE.md, fe #30).
import type { ApiEnvelope, ApiStatus, ApiUnits } from '../../components/charts/apiTypes';

export type InputName = 'selling_price' | 'purchase_price' | 'quantity' | 'fixed_cost';
export const INPUT_NAMES: readonly InputName[] = ['selling_price', 'purchase_price', 'quantity', 'fixed_cost'];

/** Source code for "내 추정" (fe #30, 2026-12-16). Other sources are sent as the text the MD chose. */
export const OWN_ESTIMATE = 'own_estimate';

export interface AssumptionIn {
  /** Integer as entered; null when empty. Text the server cannot read is sent as is and comes back as a 422. */
  value: number | string | null;
  source: string | null;
  /** YYYY-MM-DD (Korean time); not in the future. */
  checked_on: string | null;
}

export type Assumptions = Record<InputName, AssumptionIn>;

export interface SimulationRequest {
  item_id: string;
  assumptions: Assumptions;
}

export interface Scenario {
  purchase_price: number;
  margin_pct: number;
  break_even_qty: number;
  break_even_rate_pct: number;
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
  | 'not_included'
  | 'break_even'
  | 'order'
  | 'market_price'
  | 'cost_range';

export interface SimNote {
  key: NoteKey;
  text: string;
}

/**
 * 판매가 참고값 (main issue #164, KAMIS 유통업체 소매가격). **Proposed, not served yet**: field names are 김민지's
 * proposal on #164 (2026-12-21) and wait for the data PR and API_SPEC §3.1. Kept optional so the screen shows "-"
 * until the backend sends them; if the names change, change them here only.
 * Shown beside the selling-price input as a reference; never fills the input (CLAUDE.md, PTS §11.2).
 */
export interface RetailReference {
  kamis_retail_reference_price?: number | null;
  /** "kg" for g·kg items; KAMIS retail unit as is for 수박·사과·감귤·단감·배추·무 (for example "1포기", "10개"). */
  kamis_retail_reference_unit?: string | null;
  kamis_retail_reference_ym?: string | null;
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
  margin_pct: number | null;
  roi_pct: number | null;
  break_even_rate_pct: number | null;
  break_even_qty: number | null;
  break_even_qty_exact: number | null;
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
  units: ApiUnits;
  /** §5.7 fixed sentences, keyed by where they belong on the screen. */
  notes: SimNote[];
}

export type SimulationBody = ApiEnvelope<Simulation>;
