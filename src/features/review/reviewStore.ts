// PREVIEW ONLY: 도입 검토 기록 kept in this browser until `POST`·`GET /v1/reviews` (be, 12/29, main #186).
// Like the server will, a save recalculates on the server (POST /v1/simulations) and stores that result, not the
// screen's (#186). Records cannot be edited: a new save is the next version.
import { apiPost } from '../../services/api/client';
import type { ReviewRecord, ReviewStatus } from '../../services/api/reviewTypes';
import type { Assumptions, SimulationBody } from '../../services/api/simulationTypes';

const KEY = 'fa.preview.reviews';
/** Fired after a save so the sidebar 기록 redraws without a screen change. */
export const REVIEWS_CHANGED = 'fa:reviews-changed';
/** Newest first by time; timestamps come with different zone suffixes, so compare as dates, not text. */
export const byNewest = (a: { updated: string }, b: { updated: string }): number => Date.parse(b.updated) - Date.parse(a.updated);

function all(): ReviewRecord[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as ReviewRecord[];
  } catch {
    return [];
  }
}

export const listByItem = (itemId: string): ReviewRecord[] =>
  all().filter((r) => r.item_id === itemId).sort((a, b) => b.version - a.version);

export const nextVersion = (itemId: string): number => (listByItem(itemId)[0]?.version ?? 0) + 1;

/** Latest version per item, latest save first (`latest_only`). */
export function listLatest(): ReviewRecord[] {
  const latest = new Map<string, ReviewRecord>();
  for (const r of all()) if (!latest.has(r.item_id) || latest.get(r.item_id)!.version < r.version) latest.set(r.item_id, r);
  return [...latest.values()].sort((a, b) => Date.parse(b.saved_at) - Date.parse(a.saved_at));
}

export const getReview = (id: string): ReviewRecord | null => all().find((r) => r.review_id === id) ?? null;

export async function saveReview(itemId: string, assumptions: Assumptions, opinion: string, status: ReviewStatus): Promise<ReviewRecord> {
  if (status === '결재 요청' && !opinion.trim()) throw new Error("'결재 요청'으로 저장하려면 MD 의견을 먼저 적어 주세요.");
  const body = await apiPost<SimulationBody>('/simulations', { item_id: itemId, assumptions });
  const rec: ReviewRecord = {
    review_id: crypto.randomUUID(),
    item_id: itemId,
    item_name: body.data.item_name_ko,
    version: nextVersion(itemId),
    status,
    opinion,
    assumptions,
    result: body.data,
    formula_version: body.data.formula_version,
    as_of: body.meta.as_of,
    saved_at: new Date().toISOString(),
  };
  localStorage.setItem(KEY, JSON.stringify([...all(), rec]));
  window.dispatchEvent(new Event(REVIEWS_CHANGED));
  return rec;
}

/** One 기록 row per item: its versions newest first (DESIGN v0.7.16: mixed into 기록 with the conversations). */
export interface ReviewGroup {
  itemId: string;
  itemName: string;
  updated: string;
  versions: ReviewRecord[];
}

export function reviewGroups(): ReviewGroup[] {
  return listLatest().map((r) => ({ itemId: r.item_id, itemName: r.item_name, updated: r.saved_at, versions: listByItem(r.item_id) }));
}
