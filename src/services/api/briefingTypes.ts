// GET /v1/briefing response (MK04 briefing signals). PROVISIONAL: the backend has not implemented this endpoint yet
// (2026-12-15). Field names follow the prose in API_SPEC §2 (`GET /v1/briefing` row) and MARKETING_ANALYTICS §5;
// align them with the backend schema when it lands. Agreed with 김한승 on fe #46 (2026-12-16): signals as object keys,
// status `available`/`empty`/`na` with `na_reason`, `not_judged` as is, `caution` on surge items. Screens only display these values; selection, ranks, boundary
// flags and multiples are computed by the backend (CLAUDE.md, MARKETING_ANALYTICS §5).
import type { ApiEnvelope } from '../../components/charts/apiTypes';

export interface BriefingItemRef {
  item_id: string;
  item_name_ko: string;
}

/** Week range by week start dates (`YYYY-MM-DD`, Mondays). Screens show `to` + 6 days as the end (PRD §3). */
export interface WeekRange {
  from: string;
  to: string;
}

/** Month range (`YYYY-MM`). */
export interface MonthRange {
  from: string;
  to: string;
}

/**
 * `empty`: no item qualifies (PRD §3 empty signal). `na`: the signal was not computed this week (for example, interest
 * surge failed the minimum-item rule); the reason comes in `na_reason`, like other APIs and marts (김한승, fe #46).
 */
export type SignalStatus = 'available' | 'empty' | 'na';

interface SignalBase {
  rule_version: string;
  status: SignalStatus;
  /** Sentence shown when `status` is `na`; null otherwise. */
  na_reason: string | null;
}

/** 관심 급상승 (MARKETING_ANALYTICS §5.2.1). */
export interface SurgeSignal extends SignalBase {
  signal_id: 'interest_surge';
  reference_weeks: WeekRange;
  items: Array<
    BriefingItemRef & {
      rank: number;
      /** Step-3 value (latest 2 weeks ÷ preceding 12 weeks, relative to the 16 items); publishable. */
      multiple: number;
      /** Step-3 value from 1.6 to below 1.7: shown in the detail only. */
      boundary: boolean;
      season_badge: 'in_season' | 'season_end' | null;
      /** Low-volume `caution` on the base period (`mk_weekly_surge`): detail only. §5.2.1 excludes caution items from
       * selection, so a card item normally has false. */
      caution: boolean;
    }
  >;
}

export interface ShippingMonths {
  season_type: 'seasonal' | 'year_round' | null;
  basis: 'kamis' | 'settlement' | null;
  shipping_from: number | null;
  shipping_to: number | null;
  /** Set when the shipping season is `na`. */
  na_reason: string | null;
}

/** 다가오는 시즌 (MARKETING_ANALYTICS §5.2.2). */
export interface SeasonSignal extends SignalBase {
  signal_id: 'upcoming_season';
  reference_week: string;
  items: Array<
    BriefingItemRef & {
      rank: number;
      weeks_ahead: number;
      /** Typical rising start week (ISO week, MK02). */
      onset_week: number;
      onset_basis: 'shopping' | 'search';
      shipping: ShippingMonths;
    }
  >;
}

/** 성장·관심 동반 상승 (MARKETING_ANALYTICS §5.1). */
export interface GrowthSignal extends SignalBase {
  signal_id: 'growth_with_interest';
  market_period: MonthRange;
  interest_period: MonthRange;
  items: Array<
    BriefingItemRef & {
      rank: number;
      market_growth_pct: number;
      rel_interest_growth_pct: number;
      /** Market or relative interest growth below +3 pp: shown in the detail only. */
      boundary: boolean;
      /** Low-volume `caution` on the interest value (MARKETING_ANALYTICS §2): detail only. */
      caution: boolean;
    }
  >;
  /** Items with a `-` input: listed in the detail with the remaining value and the reason. */
  not_judged: Array<
    BriefingItemRef & {
      market_growth_pct: number | null;
      rel_interest_growth_pct: number | null;
      na_reason: string;
    }
  >;
}

/** Evidence gap, tab name 확인 사항 (MARKETING_ANALYTICS §5.2.3, DESIGN v0.7 §6): detail tab only. */
export interface EvidenceGapSignal extends SignalBase {
  signal_id: 'evidence_gap';
  items: Array<
    BriefingItemRef & {
      rule: 1 | 2 | 3;
      /** One line on what is missing (PRD §3). */
      missing: string;
    }
  >;
}

export interface BriefingData {
  /** Week start date of the briefing week (`YYYY-MM-DD`). */
  reference_week: string;
  /** One weekly summary line; restates signal results and creates no new numbers (API_SPEC). */
  summary: string;
  interest_surge: SurgeSignal;
  upcoming_season: SeasonSignal;
  growth_with_interest: GrowthSignal;
  evidence_gap: EvidenceGapSignal;
}

export type BriefingBody = ApiEnvelope<BriefingData>;
