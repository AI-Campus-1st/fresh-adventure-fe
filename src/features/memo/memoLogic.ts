// 수정 메모 (DESIGN §6 `.memo-chip`·`.memo-float`, §14.6; prototype-v2 `setupMemos`/`mountBasket`): drag a sentence of a
// draft or report → ✎ 수정 메모 → a note with that quote, kept in the basket; or a memo on the whole draft/report.
// The basket sends them as 메모 반영 (API_SPEC 0.7 §3.4 `notes`: 1–5 entries, 1–300 characters each), so a quote and its
// note are joined into one entry and the basket holds at most 5.

export interface Memo {
  id: string;
  /** The dragged text; null for a memo on the whole draft or report. */
  quote: string | null;
  note: string;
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

/** How long a note can be so that the quote and note fit in one API entry. */
export function noteLimit(quote: string | null): number {
  return MAX_ENTRY - (quote ? quotePart(quote).length : 0);
}

/** One `notes` entry: `“quote” note`, or the note alone. */
export function memoEntry(m: Memo): string {
  const note = m.note.trim().slice(0, noteLimit(m.quote));
  return m.quote ? `${quotePart(m.quote)}${note}` : note;
}

/** Read a sent entry back for `반영한 수정 메모`: `“quote” note` → quote and note; anything else is a whole-document memo. */
export function parseMemoEntry(entry: string): { quote: string | null; note: string } {
  const m = /^“([^”]+)” ([\s\S]*)$/.exec(entry);
  return m ? { quote: m[1] ?? null, note: m[2] ?? '' } : { quote: null, note: entry };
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
  return m.quote ? `“${m.quote}”` : `${kind} 전체`;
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
