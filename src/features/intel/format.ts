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

/** BS02 shipping season (DESIGN §14.3 출하 시기). A season across the year end has start > end. */
export function shippingText(s: ShippingSeasonApi | null): string {
  if (!s || s.status === 'na') return '—';
  if (s.season_type === 'year_round') return '연중 출하';
  if (s.season_start_month && s.season_end_month) return `${s.season_start_month}월 ~ ${s.season_end_month}월`;
  return '—';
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
  bs01: '거래 성장 (12개월)',
  bs02: '가격 안정성 (24개월)',
  mk01_yoy: '관심 전년비 (3개월)',
  mk01_prev3m: '관심 직전 3개월 대비',
  mk01_rel: '지속 관심 (다른 품목 대비)',
  mk_weekly: '주간 관심',
  mk02_onset: '관심이 오르기 시작하는 주',
};
