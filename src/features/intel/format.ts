// Text for values the API returns. Nothing is recalculated: numbers are shown as delivered, with units.
import type { ShippingSeasonApi } from '../../components/charts/apiTypes';
import type { EvidenceStatus } from '../../services/api/intelTypes';

const NF0 = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
const NF1 = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Change in percent with a sign: +9.5%, −15.2%, 0.0%. */
export function signedPct(v: number): string {
  const sign = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${sign}${NF1.format(Math.abs(v))}%`;
}

/** Level in percent, no sign: 18.2%. */
export function pct(v: number): string {
  return `${NF1.format(v)}%`;
}

export function tonnes(v: number): string {
  return `${NF0.format(v)}톤`;
}

export function period(from: string | null, to: string | null): string {
  return from && to ? `${from} ~ ${to}` : '';
}

/**
 * BS02 shipping season in the form of BUSINESS_ANALYTICS §4.10 "Product Intelligence display": `7–9월` (en dash),
 * `연중 출하`, and `-` for 고추 (`na`) or no row. A season across the year end has start > end (`12–5월`).
 * The "· 지금 제철" / "· 지금 제철 끝물" suffix follows the briefing badge rule, so it waits for the briefing API
 * instead of being judged here (fe #37 review, 민지).
 */
export function shippingText(s: ShippingSeasonApi | null): string {
  if (!s || s.status === 'na') return '-';
  if (s.season_type === 'year_round') return '연중 출하';
  const { season_start_month: from, season_end_month: to } = s;
  if (from && to) return from === to ? `${from}월` : `${from}–${to}월`;
  return '-';
}

/** DQ01 evidence status (DATA_SPEC §7) in the words of DESIGN §7. */
export const EVIDENCE_LABEL: Record<EvidenceStatus, string> = {
  sufficient: '충분',
  partial: '근거 일부',
  insufficient: '근거 부족',
  not_applicable: '해당 없음',
};

/** DQ01 indicator IDs (be INDICATOR_ORDER) as screen names. Unknown IDs are shown as they are. */
export const INDICATOR_LABEL: Record<string, string> = {
  // 화면마다 같은 이름 (12/31 혜인): 거래 성장률 (12개월) · 가격 변동성 (레이더만 가격 안정성) · 지속 관심 (3개월) · 관심 시작 주
  bs01: '거래 성장률 (12개월)',
  bs02: '가격 변동성 (24개월)',
  mk01_yoy: '관심 전년비 (3개월)',
  mk01_prev3m: '관심 직전 3개월 대비',
  mk01_rel: '지속 관심 (3개월)',
  mk_weekly: '주간 관심',
  mk02_onset: '관심 시작 주',
};
