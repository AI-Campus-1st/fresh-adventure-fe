// Minimal API response types read by the chart adapters (only the fields used).
// Shapes follow the backend (fresh-adventure-be app/schemas/item_metrics.py, common.py) and API_SPEC v0.2.

export type ApiStatus = 'available' | 'na';
export type ApiUnits = Record<string, string | null>; // column name -> unit code (API_SPEC §1 Units)

export interface ApiMeta {
  as_of: string | null; // backend: null when no row carries fetched_at
  sources: string[];
  notes: string[];
}

export interface ApiEnvelope<T> {
  data: T;
  meta: ApiMeta;
}

interface ItemRef {
  item_id: string;
  item_name_ko: string;
}

// GET /v1/items/{id}/market/monthly (settlement_volume_monthly)
export interface MarketMonthlyRow {
  ym: string;
  volume_kg: number | null; // backend types int; null allowed by CHART_INTERFACE C1
}
export type MarketMonthlyResponse = ApiEnvelope<ItemRef & { rows: MarketMonthlyRow[]; units: ApiUnits }>;

// GET /v1/items/{id}/prices/monthly (kamis_wholesale_monthly), ordered by variety, ym
export interface PriceMonthlyRow {
  variety: string;
  ym: string;
  month_avg: number;
  unit: string; // KAMIS unit string, e.g. '10kg'
  grade: string;
  price_days: number;
}
export type PricesMonthlyResponse = ApiEnvelope<ItemRef & { rows: PriceMonthlyRow[]; units: ApiUnits }>;

// GET /v1/items/{id}/price-index/monthly (bs02_price_index_monthly), 24 rows
export interface PriceIndexRow {
  ym: string;
  month: number;
  shipping_month: boolean;
  status: ApiStatus;
  index_pct: number | null;
  na_reason: string | null;
}
export type PriceIndexMonthlyResponse = ApiEnvelope<ItemRef & { rows: PriceIndexRow[]; units: ApiUnits }>;

// GET /v1/items/{id}/market (bs01_market_growth)
export type MarketResponse = ApiEnvelope<
  ItemRef & {
    status: ApiStatus;
    na_reason: string | null;
    growth_pct: number | null;
    recent_from: string;
    recent_to: string;
    units: ApiUnits;
  }
>;

// GET /v1/items/{id}/interest (mk01_interest)
export type InterestResponse = ApiEnvelope<
  ItemRef & {
    rel_status: ApiStatus;
    rel_na_reason: string | null;
    interest_growth_yoy_rel_pct: number | null;
    latest_from: string;
    latest_to: string;
    units: ApiUnits;
  }
>;

// GET /v1/items/{id}/price-volatility (bs02_price_volatility)
export type PriceVolatilityResponse = ApiEnvelope<
  ItemRef & {
    status: ApiStatus;
    na_reason: string | null;
    cv_pct: number | null;
    window_from: string;
    window_to: string;
    units: ApiUnits;
  }
>;

// GET /v1/items (item + bs02_shipping_season). A season across the year end has start > end.
export interface ShippingSeasonApi {
  status: ApiStatus;
  na_reason: string | null;
  season_type: 'seasonal' | 'year_round' | null;
  basis: 'kamis' | 'settlement' | null;
  season_start_month: number | null;
  season_end_month: number | null;
}
export interface ItemApi extends ItemRef {
  item_name_en: string;
  item_group: 'Fruit' | 'Vegetable';
  shipping_season: ShippingSeasonApi | null; // null only if the mart has no season row
}
export type ItemsResponse = ApiEnvelope<ItemApi[]>;

// MK02 onset week (mart mk02_onset, data PR #59): GET /v1/items/{id}/onset (be #22, API_SPEC v0.4 §2).
// The adapter reads these four fields; the backend also sends shop_onset_week, search_onset_week, years_total,
// years_in_window and note. On `na` rows `basis` is still set (the item's basis); the adapter ignores it there.
export interface OnsetInput {
  onset_week: number | null; // ISO week (unit `iso_week`)
  basis: 'shopping' | 'search' | null;
  status: ApiStatus;
  na_reason: string | null;
}
export type OnsetResponse = ApiEnvelope<ItemRef & OnsetInput & { units: ApiUnits }>;

// GET /v1/items/{id}/evidence: dq01_evidence_status rows (API_SPEC §2; be #15, app/schemas/evidence.py).
// Only the fields the adapters read; the backend also sends coverage counts, freshness and periods.
export interface EvidenceRow {
  indicator_id: string;
  evidence_status: 'sufficient' | 'partial' | 'insufficient' | 'not_applicable';
  na_code: string | null;
  na_reason: string | null;
  coverage_pct: number | null;
  caution: boolean | null; // mart: true/false/empty
  evidence_note: string | null; // the backend always sends a string
}
export type EvidenceResponse = ApiEnvelope<ItemRef & { rows: EvidenceRow[]; units: ApiUnits }>;
