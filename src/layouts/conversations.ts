// 사이드바 기록의 대화 묶음 (DESIGN §13.1·§6 리포트 행, prototype-v2 renderSidebar). Until there is a conversation API,
// a conversation is one question and every record that follows from it through `parent_research_id` (the report made
// from a draft, memo revisions). Names follow DESIGN §6 (12/11 혜인): numbers start at 1 in each conversation; a draft
// is `[초안] 리포트 n`; once a report is made from it, the draft becomes that report (prototype-v2 `r.draft = false`):
// the draft row is hidden and the report keeps the draft's n (`리포트 n`). A memo revision takes the next n.
import { questionHead } from '../features/memo/memoLogic';
import type { ReportSummary } from '../services/api/researchTypes';

export interface ConvEntry {
  id: string;
  /** `리포트 n`, or `답변 n` for AI01 answers. */
  name: string;
  draft: boolean;
  busy: boolean;
  /** Records shown as this row: the draft a report was made from. */
  merged: string[];
  /** completed: the record can give a subtitle. */
  done: boolean;
  question: string | null;
  createdAt: string;
  state: ReportSummary['state'];
  /** The row this one was revised from with memos (`↳ 리포트 k에서 수정`); null for the first question's row. */
  revisedFrom: string | null;
  /** 1/2 혜인: 목록 제목을 '품목 리포트'로 (질문 글 대신). */
  itemIds: string[];
}

export interface Conversation {
  /** research_id of the first record. */
  id: string;
  title: string;
  /** Latest change in the conversation (ISO). */
  updated: string;
  /** Newest first, like prototype-v2. */
  entries: ConvEntry[];
  /** When the first record was made (ISO). */
  started: string;
}

/** True when the row stands for the record `id` (itself, or the draft it was made from). */
export const entryHolds = (e: ConvEntry, id: string | null) => !!id && (e.id === id || e.merged.includes(id));

/** Folded state the user chose; otherwise a conversation is open when it holds the open record. */
export function convOpen(c: Conversation, open: Record<string, boolean>, activeId: string | null): boolean {
  return c.id in open ? !!open[c.id] : c.entries.some((e) => entryHolds(e, activeId));
}

/** Group records into conversations, newest change first. Parents outside `rows` make their child a new root. */
export function groupConversations(rows: readonly ReportSummary[]): Conversation[] {
  const byId = new Map(rows.map((r) => [r.research_id, r]));
  const rootOf = (r: ReportSummary): ReportSummary => {
    const seen = new Set<string>();
    let cur = r;
    while (cur.parent_research_id && byId.has(cur.parent_research_id) && !seen.has(cur.research_id)) {
      seen.add(cur.research_id);
      cur = byId.get(cur.parent_research_id)!;
    }
    return cur;
  };
  const groups = new Map<string, ReportSummary[]>();
  for (const r of rows) {
    const root = rootOf(r).research_id;
    groups.set(root, [...(groups.get(root) ?? []), r]);
  }
  const convs: Conversation[] = [];
  for (const [rootId, list] of groups) {
    const root = byId.get(rootId)!;
    const asc = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.research_id.localeCompare(b.research_id));
    const no = new Map<string, number>();
    let n = 0;
    // Drafts that became a report (a report was made from them) are shown as that report.
    const madeFrom = new Map<string, string>();
    for (const r of asc) {
      const parent = r.parent_research_id ? byId.get(r.parent_research_id) : undefined;
      if (r.mode === 'report' && parent?.mode === 'draft' && !madeFrom.has(parent.research_id)) madeFrom.set(parent.research_id, r.research_id);
    }
    const all: ConvEntry[] = asc.map((r) => {
      const parent = r.parent_research_id ? byId.get(r.parent_research_id) : undefined;
      // A report made from a draft is that draft's report: same number.
      const k = r.mode === 'report' && parent?.mode === 'draft' && no.has(parent.research_id) ? no.get(parent.research_id)! : ++n;
      no.set(r.research_id, k);
      const word = r.mode === 'draft' || r.mode === 'report' ? '리포트' : r.mode === 'item_interpretation' ? 'AI 해석' : '답변';
      const merged = r.mode === 'report' && parent && madeFrom.get(parent.research_id) === r.research_id ? [parent.research_id] : [];
      // A memo revision points at its parent; a report made from a draft takes the draft's origin.
      const origin = merged.length ? parent?.parent_research_id : r.parent_research_id;
      const from = origin && byId.has(origin) ? origin : null;
      return {
        id: r.research_id,
        name: `${word} ${k}`,
        draft: r.mode === 'draft',
        busy: r.state === 'queued' || r.state === 'running',
        merged,
        done: r.state === 'completed',
        question: r.question,
        createdAt: r.created_at,
        state: r.state,
        revisedFrom: from,
        itemIds: r.item_ids ?? [],
      };
    });
    // Point `revisedFrom` at the row name (a hidden draft is its report's row).
    const rowOf = (id: string) => all.find((e) => e.id === id && !madeFrom.has(e.id)) ?? all.find((e) => e.merged.includes(id));
    for (const e of all) e.revisedFrom = e.revisedFrom ? (rowOf(e.revisedFrom)?.name ?? null) : null;
    const entries = all.filter((e) => !madeFrom.has(e.id));
    convs.push({
      id: rootId,
      title: questionHead(root.question) || (root.mode === 'item_interpretation' ? 'AI 해석' : '질문 없음'),
      updated: asc.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), root.updated_at),
      entries: entries.reverse(),
      started: root.created_at,
    });
  }
  return convs.sort((a, b) => b.updated.localeCompare(a.updated));
}

// 부제 (꼬리표) of a row, by rule rather than AI text (12/23 혜인; prototype-v2 `subtitleFor` was also rule-based):
// - a 메모 반영 record: the MD's first memo without its quote and its asking ending (`수박은 빼고 참외로 바꿔 줘` →
//   `수박은 빼고 참외로 바꿔`), `외 n` for more memos;
// - otherwise the candidates: `딸기·참외 후보`, `딸기·참외 외 2 후보`, `후보 없음`.
// A report made from a draft takes the draft's tag (they are one row).

const ASKING_END = /\s*(?:해\s*주실\s*수\s*있어요|해\s*주시겠어요|해\s*주세요|해\s*줘요|해\s*줄래|해\s*줘|주세요|줘요|줄래|줘|부탁해요|부탁해)[\s.!?~]*$/;
const QUOTED = /^“[^”]+” /;

/** `수박은 빼고 참외로 바꿔 줘` → `수박은 빼고 참외로 바꿔`. */
export function memoGist(entry: string): string {
  const note = entry.replace(QUOTED, '').trim();
  const cut = note.replace(ASKING_END, '').trim();
  return cut || note;
}

/** The tag of one record from its detail (`GET /reports/{id}`), or null when it cannot be made. */
export function rowTag(data: { notes?: string[]; result: { candidates: { item_name_ko: string }[] } | null } | null): string | null {
  if (!data) return null;
  const notes = (data.notes ?? []).filter((n) => n.trim());
  if (notes.length) return `${memoGist(notes[0]!)}${notes.length > 1 ? ` 외 ${notes.length - 1}` : ''}`;
  if (!data.result) return null;
  const names = data.result.candidates.map((c) => c.item_name_ko);
  if (names.length === 0) return '후보 없음';
  return `${names.slice(0, 2).join('·')}${names.length > 2 ? ` 외 ${names.length - 2}` : ''} 후보`;
}

/** 1/2 혜인: 대화 제목 — 품목이 있으면 '미나리·참외 리포트'(질문 글만으로는 무슨 리포트인지 몰라서), 없으면 질문 그대로.
 *  기록 › 리포트 목록과 대화 화면이 같은 제목을 써요. */
export function convTitle(c: Conversation, nameOf: (id: string) => string): { title: string; byItems: boolean } {
  const ids = c.entries.find((e) => (e.itemIds ?? []).length)?.itemIds ?? [];
  if (!ids.length) return { title: c.title, byItems: false };
  const newest = c.entries[0];
  const kind = newest?.name.startsWith('AI 해석') ? 'AI 해석' : newest?.name.startsWith('답변') ? '답변' : '리포트';
  return { title: `${ids.map(nameOf).join('·')} ${kind}`, byItems: true };
}
