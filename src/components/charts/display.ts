// Display helpers shared by the chart components: number and caption text, evidence states (CHART_INTERFACE §5,
// DESIGN §7). Pure functions, no React, so they are unit tested on their own.

import { PARTIAL_EVIDENCE_LABEL } from './adapters';
import type { ChartSourceMeta, EvidenceBadge } from './types';

const nf = (digits: number) => new Intl.NumberFormat('ko-KR', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
const NF0 = nf(0);
const NF1 = nf(1);
const PCT = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

/** A negative number always takes the minus sign − (U+2212), never a hyphen; `plus` adds + to a positive one. */
export function withSign(value: number, text: string, plus = false): string {
  return `${value < 0 ? '−' : plus && value > 0 ? '+' : ''}${text}`;
}

/**
 * Thousands separators; tonnes keep one decimal, prices none (DESIGN §7: comma, % with one decimal). The unit is
 * written right after the number, as in DESIGN and the prototype (`15,920원/kg`, `1,234.6톤`).
 * `signed`: a change (growth) shows + or − (DESIGN §2.4); a level such as volatility does not.
 */
export function formatValue(value: number, unitLabel: string, signed = false): string {
  const abs = Math.abs(value);
  if (unitLabel === '%') return withSign(value, `${PCT.format(abs)}%`, signed);
  if (unitLabel.startsWith('원')) return withSign(value, `${NF0.format(abs)}${unitLabel}`, signed);
  return withSign(value, `${NF1.format(abs)}${unitLabel}`, signed);
}

/** Index cells (C3, C5): one decimal as in the mart, no unit (100 = same month in a normal year). */
export function formatIndex(value: number): string {
  return NF1.format(value);
}

/** DESIGN §7 caption `출처 · 기간 · 기준일`; the as-of date is left out when the API had none (CHART_INTERFACE §7 ②). */
export function captionText(meta: ChartSourceMeta): string {
  const parts = [meta.source, `${meta.period.from} ~ ${meta.period.to}`];
  if (meta.asOf) parts.push(`기준일 ${meta.asOf}`);
  return parts.filter(Boolean).join(' · ');
}

/**
 * How a single-item chart shows its DQ01 evidence (§5):
 * - 'chart': draw it (sufficient, or no evidence passed: the adapter already dropped MK01 caution-only partial)
 * - 'partial': draw it and end the caption with `근거 일부 · {note}`
 * - 'insufficient': no chart; N/A badge and the reason
 * - 'not_applicable': no chart; `해당 없음` and the reason (a normal gap, not a warning)
 */
export type EvidenceView =
  | { kind: 'chart' }
  | { kind: 'partial'; text: string }
  | { kind: 'insufficient'; reason: string }
  | { kind: 'not_applicable'; reason: string };

export function evidenceView(evidence: EvidenceBadge | undefined): EvidenceView {
  if (!evidence) return { kind: 'chart' };
  switch (evidence.status) {
    case 'sufficient':
      return { kind: 'chart' };
    case 'partial':
      return { kind: 'partial', text: evidence.note ? `${PARTIAL_EVIDENCE_LABEL} · ${evidence.note}` : PARTIAL_EVIDENCE_LABEL };
    case 'insufficient':
      return { kind: 'insufficient', reason: evidence.naReason ?? evidence.note ?? '' };
    case 'not_applicable':
      return { kind: 'not_applicable', reason: evidence.naReason ?? evidence.note ?? '' };
  }
}

/** 'YYYY-MM' header text for a month column: `YY.M` where the year changes (and in the first column), else `M`. */
export function monthHeader(ym: string, previousYm: string | null): string {
  const year = ym.slice(2, 4);
  const month = Number(ym.slice(5, 7));
  return previousYm === null || previousYm.slice(0, 4) !== ym.slice(0, 4) ? `${year}.${month}` : String(month);
}
