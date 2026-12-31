// 수정 메모 (DESIGN §6 `.memo-chip`·`.memo-float`, §14.6; prototype-v2 `setupMemos`/`mountBasket`): drag a sentence of a
// draft or report → ✎ 수정 메모 → a note with that quote, kept in the basket; or a memo on the whole draft/report.
// The basket sends them as 메모 반영 (API_SPEC 0.7 §3.4 `notes`: 1–5 entries, 1–300 characters each), so a quote and its
// note are joined into one entry and the basket holds at most 5.

export interface Memo {
  id: string;
  /** The dragged text; null for a memo on the whole draft or report. */
  quote: string | null;
  note: string;
  /** 12/31 혜인: 리포트 밖 화면에서 단 메모의 자리 — 예: '상품 인텔리전스 · 딸기 · 비즈니스 분석'. */
  where?: string;
}

export const MAX_MEMOS = 5;
export const MAX_ENTRY = 300;
/** Longer quotes are cut (prototype-v2: 120). */
export const MAX_QUOTE = 120;

/** Collapse whitespace and cut a dragged selection to MAX_QUOTE characters (with `…`). */
export function cleanQuote(text: string): string {
  // Curly quotes inside the quote become straight ones, so `parseMemoEntry` splits at the closing ” we add (민지 fe #78 review).
  const t = text.replace(/\s+/g, ' ').replace(/[“”]/g, '"').trim();
  return t.length > MAX_QUOTE ? `${t.slice(0, MAX_QUOTE)}…` : t;
}

const quotePart = (quote: string) => `“${quote}” `;
const wherePart = (where?: string) => (where ? `[${where}] ` : '');

/** How long a note can be so that the quote and note fit in one API entry. */
export function noteLimit(quote: string | null, where?: string): number {
  return MAX_ENTRY - (quote ? quotePart(quote).length : 0) - wherePart(where).length;
}

/** One `notes` entry: `[where] “quote” note`, `“quote” note`, or the note alone. */
export function memoEntry(m: Memo): string {
  const note = m.note.trim().slice(0, noteLimit(m.quote, m.where));
  return `${wherePart(m.where)}${m.quote ? quotePart(m.quote) : ''}${note}`;
}

/** Read a sent entry back for `반영한 수정 메모`: `“quote” note` → quote and note; anything else is a whole-document memo. */
export function parseMemoEntry(entry: string): { quote: string | null; note: string; where?: string } {
  const w = /^\[([^\]]+)\] ([\s\S]*)$/.exec(entry);
  const where = w?.[1];
  const rest = w ? (w[2] ?? '') : entry;
  const m = /^“([^”]+)” ([\s\S]*)$/.exec(rest);
  const out = m ? { quote: m[1] ?? null, note: m[2] ?? '' } : { quote: null, note: rest };
  return where ? { ...out, where } : out;
}

/** The `notes` of the revision request: memos with a note, in the order they were put in. */
export function memoEntries(memos: Memo[]): string[] {
  return memos
    .filter((m) => m.note.trim())
    .slice(0, MAX_MEMOS)
    .map(memoEntry);
}

/** The label above a memo in the basket. */
export function memoLabel(m: Memo, kind: string): string {
  const at = m.where ? `${m.where} · ` : '';
  return m.quote ? `${at}“${m.quote}”` : m.where ? m.where : `${kind} 전체`;
}

/** The basket for one draft or report, kept for the browser tab (sessionStorage) so a reload keeps it. */
const key = (researchId: string) => `fa-memos:${researchId}`;

export function loadMemos(researchId: string, store: Pick<Storage, 'getItem'> | null = safeSession()): Memo[] {
  try {
    const v = JSON.parse(store?.getItem(key(researchId)) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as Memo[]).filter((m) => m && typeof m.note === 'string').slice(0, MAX_MEMOS) : [];
  } catch {
    return [];
  }
}

export function saveMemos(researchId: string, memos: Memo[], store: Pick<Storage, 'setItem' | 'removeItem'> | null = safeSession()) {
  try {
    if (memos.length) store?.setItem(key(researchId), JSON.stringify(memos));
    else store?.removeItem(key(researchId));
  } catch {
    // Storage unavailable: the basket stays in memory.
  }
}

function safeSession(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * 12/31 혜인: 인텔·후보 비교 '리포트로 정리'가 만든 질문 글(ReportFocus.focusQuestion)을 다시 나눠요 —
 * 기록·리포트 제목엔 첫 문장(head)만, 리포트 머리에는 꼭 넣을 것·넣은 메모를 따로 줄로.
 */
export function questionParts(q: string): { head: string; focus: string[]; memos: string[] } {
  const [before = '', memoPart] = q.split(' MD 메모: ');
  const f = /^([\s\S]*?) 특히 (.+?) 중심으로 정리해 줘\.$/.exec(before.trim());
  const head = (f ? (f[1] ?? '') : before).trim();
  const focus = f?.[2] ? f[2].split(' · ').map((x) => x.trim()).filter(Boolean) : [];
  const memos = memoPart ? memoPart.split(' / ').map((x) => x.trim()).filter(Boolean) : [];
  return { head: head || q, focus, memos };
}

/** 기록 제목용: 질문의 첫 문장. */
export const questionHead = (q: string | null): string | null => (q ? questionParts(q).head : q);

/**
 * 고른 글이 메모로 담으면 안 되는 구역(`[data-no-memo]`, 예: 11번가 글)에 조금이라도 걸치는지.
 * 11번가 자료는 저장·전송 금지라(약관 제6조 ④) 브라우저 메모나 AI 질문으로 보내지 않아요(#194 선진 12/31).
 */
export function touchesNoMemo(range: Pick<Range, 'intersectsNode'>, zones: Node[]): boolean {
  return zones.some((z) => range.intersectsNode(z));
}
