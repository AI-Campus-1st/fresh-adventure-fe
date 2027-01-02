// Response fields the 상품 인텔리전스 page reads, beyond the chart types in components/charts/apiTypes.ts.
// Shapes follow the backend (fresh-adventure-be app/schemas/item_metrics.py, evidence.py, items.py).
import type { ApiEnvelope, ApiStatus, ApiUnits, EvidenceRow, ShippingSeasonApi } from '../../components/charts/apiTypes';

export type EvidenceStatus = 'sufficient' | 'partial' | 'insufficient' | 'not_applicable';

interface ItemRef {
  item_id: string;
  item_name_ko: string;
  item_group: 'Fruit' | 'Vegetable';
}

export interface ItemSummary extends ItemRef {
  item_name_en: string;
  shipping_season: ShippingSeasonApi | null;
  indicators: Array<{ indicator_id: string; indicator_status: ApiStatus; evidence_status: EvidenceStatus }>;
}
export type ItemsBody = ApiEnvelope<ItemSummary[]>;

export type MarketBody = ApiEnvelope<
  ItemRef & {
    status: ApiStatus;
    na_reason: string | null;
    recent_12m_tonnes: number | null;
    growth_pct: number | null;
    recent_from: string;
    recent_to: string;
    previous_from: string;
    previous_to: string;
    note: string | null;
  }
>;

export type VolatilityBody = ApiEnvelope<
  ItemRef & {
    status: ApiStatus;
    na_reason: string | null;
    cv_pct: number | null;
    caution: boolean;
    caution_reason: string | null;
    window_from: string;
    window_to: string;
    note: string | null;
  }
>;

export type InterestBody = ApiEnvelope<
  ItemRef & {
    keywords: string | null;
    yoy_status: ApiStatus;
    interest_growth_yoy_pct: number | null;
    rel_status: ApiStatus;
    rel_na_reason: string | null;
    interest_growth_yoy_rel_pct: number | null;
    /** 1/2: 전체 품목의 작년 대비 관심 변화 중앙값(상대 관심의 기준). */
    median_yoy_pct?: number | null;
    latest_from: string;
    latest_to: string;
    prior_year_from: string;
    prior_year_to: string;
  }
>;

/** The chart adapters' evidence row plus the fields the 근거 문서 table shows. */
export interface EvidenceRowFull extends EvidenceRow {
  coverage_observed: number;
  coverage_expected: number;
  period_from: string | null;
  period_to: string | null;
  evidence_note: string;
}
export type EvidenceBody = ApiEnvelope<ItemRef & { rows: EvidenceRowFull[]; units: ApiUnits }>;
