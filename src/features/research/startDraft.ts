// AI 소싱 질문 → 리포트 초안 (AI02, be #35; DESIGN §13.2 흐름 `질문 보내기 ──▶ 리포트 초안(구성안) ─[리포트 생성하기]─▶ 리포트`).
// The question is sent as `mode: "draft"` and the screen moves to the report page at once (#/report/<draft id>), which
// shows `탐험 중`, then the outline and `리포트 생성하기`. The draft is a saved record, so a reload keeps it.
import { ApiError, apiPost } from '../../services/api/client';
import type { ResearchRequest, ResearchStartResponse } from '../../services/api/researchTypes';
import { RESEARCH_UNAVAILABLE } from './runResearch';

export type Post = (path: string, body: unknown) => Promise<unknown>;

/** The API takes questions of 1–500 characters (API_SPEC 0.7 §3.4); the question box stops there. */
export const MAX_QUESTION = 500;

/** POST /v1/research in draft mode; resolves with the new draft's research_id. */
export async function startDraft(question: string, post: Post = apiPost): Promise<string> {
  const body: ResearchRequest = { mode: 'draft', question: question.trim() };
  const res = (await post('/research', body)) as ResearchStartResponse;
  return res.data.research_id;
}

/** 메모 반영 on a draft or report: a new record of the parent's mode (API_SPEC 0.7 §3.4); resolves with its id. */
export async function startRevision(parentId: string, notes: string[], post: Post = apiPost): Promise<string> {
  const body: ResearchRequest = { parent_research_id: parentId, notes };
  const res = (await post('/research', body)) as ResearchStartResponse;
  return res.data.research_id;
}

/** What the question box says when the draft could not be started. */
export function startErrorText(e: unknown): string {
  if (e instanceof ApiError && [404, 405, 501].includes(e.status)) return RESEARCH_UNAVAILABLE;
  return `질문을 보내지 못했어요. (${e instanceof Error ? e.message : String(e)})`;
}
