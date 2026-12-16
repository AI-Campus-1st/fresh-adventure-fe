// Display text for briefing values the API returns (PRD §3 copy rules, DESIGN §7). Nothing here selects or ranks
// items or recomputes a signal value; it only turns delivered values into screen text.
import type { MonthRange, ShippingMonths, WeekRange } from '../../services/api/briefingTypes';

const DAY_MS = 86_400_000;
const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];

function utcDate(ymd: string): Date {
  const [y = 0, m = 1, d = 1] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

const md = (t: Date) => `${t.getUTCMonth() + 1}/${t.getUTCDate()}`;

/** Briefing week label: `2026-12-07` → `12/7(월)`. */
export function weekLabel(weekStart: string): string {
  const t = utcDate(weekStart);
  return `${md(t)}(${WEEKDAY[t.getUTCDay()]})`;
}

/**
 * Weekly span from week start dates (PRD §3): first week's start to the last week's start + 6 days.
 * `{ from: '2026-11-30', to: '2026-12-07' }` → `11/30~12/13 (2주)`.
 */
export function weekSpan(r: WeekRange): string {
  const from = utcDate(r.from);
  const to = utcDate(r.to);
  const end = new Date(to.getTime() + 6 * DAY_MS);
  const weeks = Math.round((to.getTime() - from.getTime()) / (7 * DAY_MS)) + 1;
  return `${md(from)}~${md(end)} (${weeks}주)`;
}

/** Monthly span (PRD §3): `2026-08`–`2026-10` → `2026년 8~10월`; across years → `2025년 11월~2026년 10월`. */
export function monthSpan(r: MonthRange): string {
  const [fy = 0, fm = 0] = r.from.split('-').map(Number);
  const [ty = 0, tm = 0] = r.to.split('-').map(Number);
  if (fy === ty) return fm === tm ? `${fy}년 ${fm}월` : `${fy}년 ${fm}~${tm}월`;
  return `${fy}년 ${fm}월~${ty}년 ${tm}월`;
}

/** Upcoming-season card value (PRD §3): within 4 weeks `지금 준비`, later `n주 뒤 시작`. */
export function weeksAheadText(weeksAhead: number): string {
  return weeksAhead <= 4 ? '지금 준비' : `${weeksAhead}주 뒤 시작`;
}

/** Surge multiple as delivered, one decimal: `×1.9`. */
export function multipleText(v: number): string {
  return `×${v.toFixed(1)}`;
}

export const SEASON_BADGE_TEXT = { in_season: '제철', season_end: '제철 끝물' } as const;

/** Badge explanations (PRD §3, [Proposed]). */
export const SEASON_BADGE_HELP = {
  in_season: '지금이 이 품목이 많이 출하되는 시기예요. 도매시장 출하 기록으로 정했고, 관심도와는 따로 봐요.',
  season_end: '이번 달이 출하 시기의 마지막 달이에요. 다음 달부터 출하가 크게 줄어요.',
} as const;

/** Shipping months in [근거 보기] (PRD §3): `3~8월` · source, `연중 출하`, or the `na` reason. */
export function shippingMonthsText(s: ShippingMonths): string {
  if (s.na_reason) return s.na_reason;
  if (s.season_type === 'year_round') return '연중 출하';
  if (s.shipping_from && s.shipping_to) {
    const months = s.shipping_from === s.shipping_to ? `${s.shipping_from}월` : `${s.shipping_from}~${s.shipping_to}월`;
    const src = s.basis === 'kamis' ? 'KAMIS 가격 조사 월 기준' : s.basis === 'settlement' ? '도매시장 출하 물량 기준' : '';
    return src ? `${months} · ${src}` : months;
  }
  return '-';
}

/** Korean particle by final consonant: josa('무', '이', '가') → '가'. */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const c = word.charCodeAt(word.length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0 ? withFinal : withoutFinal;
}
