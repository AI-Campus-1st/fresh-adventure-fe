// Report page rules that do not depend on the report's section shape (fe #64, DESIGN §14.6): which items the report
// is about, the `자료 충실도` of each evidence row, the "data refreshed since the report" check, and history labels.
// Values are shown as the API returns them; nothing here recomputes an analytical result (CLAUDE.md).
import { questionHead } from '../memo/memoLogic';
import { chartEvidence, type EvidenceResponse } from '../../components/charts';
import { EVIDENCE_LABEL } from '../intel/format';
import type { EvidenceStatusCell } from '../research/ResearchView';
import type {
  EvidenceEntry,
  ReportSectionKey,
  ReportSummary,
  ResearchData,
  ResearchMode,
  ResearchOutcome,
} from '../../services/api/researchTypes';

/** Shown when the data behind the screen is newer than the report (fe #64, 지혜인 proposal, 김한승 agreed). */
export const REFRESHED_NOTE = '리포트 작성 뒤 데이터가 갱신됐어요.';

/** Under the evidence table: the status column is today's data, not the report's (fe #64). */
export const STATUS_NOW_NOTE = '자료 충실도는 지금 데이터 기준이에요.';

/**
 * Items of a report, in reading order: candidates first (the order the AI gave), then the question's items, then items
 * that only appear in the evidence. Each item once.
 */
export function reportItemIds(data: ResearchData): string[] {
  const out: string[] = [];
  const add = (id: string | null | undefined) => {
    if (id && !out.includes(id)) out.push(id);
  };
  data.result?.candidates.forEach((c) => add(c.item_id));
  data.result?.report?.sections.forEach((sec) => sec.item_ids.forEach(add));
  data.result?.outline?.sections.forEach((sec) => sec.item_ids.forEach(add));
  data.item_ids.forEach(add);
  data.result?.evidence.forEach((e) => add(e.item_id));
  return out;
}

/** DQ01 indicator behind each analytical API the AI read (`/v1/items/{id}/<path>`). Others have no status. */
const INDICATOR_BY_API: Record<string, string> = {
  market: 'bs01',
  'market/monthly': 'bs01',
  'price-volatility': 'bs02',
  'prices/monthly': 'bs02',
  'price-index/monthly': 'bs02',
  interest: 'mk01_rel', // the screens read MK01 as 지속 관심 (3개월), DESIGN §14.4
  onset: 'mk02_onset',
};

export function indicatorOfEvidence(e: EvidenceEntry): string | null {
  const m = /^\/v1\/items\/[^/]+\/(.+)$/.exec(e.source_api);
  return (m && INDICATOR_BY_API[m[1]!]) ?? null;
}

/**
 * `자료 충실도` cell for one evidence row, from that item's GET /evidence. The same rule as the charts: an MK01 partial
 * that comes only from the low-volume caution is not shown as partial (CHART_INTERFACE §5, main #119 D2), so it reads
 * `충분`, with its `evidence_note` kept under it. No indicator, or the item's evidence not loaded → null (`—`).
 */
export function evidenceStatusCell(e: EvidenceEntry, evidence: EvidenceResponse | null): EvidenceStatusCell | null {
  const indicator = indicatorOfEvidence(e);
  if (!indicator || !evidence || evidence.data.item_id !== e.item_id) return null;
  const row = evidence.data.rows.find((r) => r.indicator_id === indicator);
  if (!row) return null;
  const badge = chartEvidence(row);
  // Caution-only MK01 partial reads 충분 but keeps its note (the low-volume sentence), so the table does not drop it
  // (김민지 fe #77 review). A plain 충분 row shows the server's `evidence_note` too ("관측 24/24개월"): why it is 충분.
  if (!badge) return { text: EVIDENCE_LABEL.sufficient, note: row.evidence_note || null };
  const note =
    badge.status === 'partial' ? badge.note : badge.status === 'sufficient' ? row.evidence_note || null : (badge.naReason ?? badge.note);
  return { text: EVIDENCE_LABEL[badge.status], note: note ?? null };
}

/**
 * True when today's data is newer than the report: compare the report's `meta.as_of` (latest `fetched_at` of its
 * evidence) with the current `meta.as_of` by date. Either one unknown → false (no note rather than a wrong one).
 */
export function refreshedSince(reportAsOf: string | null, currentAsOf: string | null): boolean {
  if (!reportAsOf || !currentAsOf) return false;
  return currentAsOf.slice(0, 10) > reportAsOf.slice(0, 10);
}

/** `YYYY-MM-DD HH:mm` in the viewer's time zone, from an ISO time. Unparseable → as given. */
export function dateTimeText(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** `YYYY-MM-DD` of a moment in Korea (Asia/Seoul), not UTC: `toISOString()` gives the day before until 09:00 KST. */
export function seoulDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

const OUTCOME_TEXT: Record<ResearchOutcome, string> = {
  answered: '답변 완료',
  no_match: '맞는 품목 없음',
  insufficient_evidence: '근거 부족',
  out_of_scope: '범위 밖 질문',
  unsupported: '아직 못 하는 질문',
};

/** State word for one history row. */
export function summaryState(r: ReportSummary): string {
  if (r.state === 'queued' || r.state === 'running') return '탐험 중';
  if (r.state === 'failed') return '끝내지 못함';
  return r.outcome ? OUTCOME_TEXT[r.outcome] : '답변 완료';
}

/** History tag for the AI02 steps; AI01 answers have none. */
export const MODE_TAG: Partial<Record<ResearchMode, string>> = { draft: '초안', report: '리포트' };

/** The 10 report sections in order (fe #64 table); the screen numbers them 1–10 by this order. */
export const SECTION_ORDER: readonly ReportSectionKey[] = [
  'summary',
  'comparison',
  'items',
  'business',
  'marketing',
  'grade',
  'evidence',
  'risks',
  'next_steps',
  'conclusion',
];

/**
 * 1/2 혜인(12/31 멘토 '업무 보고서 형태'): 리포트 본문은 결론부터 — 결론 → 요약 → (핵심 숫자) → 분석 → 리스크 → 추가 조사,
 * 근거 자료·출처는 부록처럼 맨 끝. 초안(outline)은 SECTION_ORDER 그대로.
 */
export const REPORT_ORDER: readonly ReportSectionKey[] = [
  'conclusion',
  'summary',
  'comparison',
  'items',
  'business',
  'marketing',
  'grade',
  'risks',
  'next_steps',
  'evidence',
];

/** Sections in the fixed order, whatever order they arrive in; unknown keys go last. */
export function orderSections<T extends { key: string }>(sections: readonly T[], order: readonly string[] = SECTION_ORDER): T[] {
  const rank = (k: string) => {
    const i = order.indexOf(k);
    return i === -1 ? order.length : i;
  };
  return [...sections].sort((a, b) => rank(a.key) - rank(b.key));
}

/** `관찰 기간` text: `2025-11 ~ 2026-10`, or `-` when the server sent none. */
export function periodText(p: { from: string; to: string } | null | undefined): string {
  return p ? `${p.from} ~ ${p.to}` : '-';
}

/** Title of a history row or report: the report title, the question, or the AI 해석 label in item_interpretation mode. */
export function reportTitle(r: { mode: string; question: string | null; reportTitle?: string | null }, itemName?: string): string {
  if (r.reportTitle) return r.reportTitle;
  if (r.question) return questionHead(r.question) ?? r.question;
  return r.mode === 'item_interpretation' ? `AI 해석${itemName ? ` · ${itemName}` : ''}` : '질문 없음';
}

/**
 * 1/2 혜인: 품목이 2개 이상인 리포트(후보 비교에서 온 것)는 후보 비교 화면 순서로 — 결론 → 요약 → 후보 비교(비교표·히트맵·막대)
 * → 소싱 지표(레이더) → 품목 요약 → 비즈니스·마케팅 → 리스크 → 추가 조사 → 근거. 품목 하나면 REPORT_ORDER.
 */
export const REPORT_ORDER_MULTI: readonly ReportSectionKey[] = [
  'conclusion',
  'summary',
  'comparison',
  'grade',
  'items',
  'business',
  'marketing',
  'risks',
  'next_steps',
  'evidence',
];
