// 도입 검토 기록 (main #186 (a), DESIGN v0.7.16 §14.5·§14.6). Shape from 김한승's #186 proposal; the API (be, 12/29)
// is not here yet, so features/review/reviewStore.ts keeps records in this browser for the preview.
import type { Assumptions, Simulation } from './simulationTypes';

export type ReviewStatus = '초안' | '검토 중' | '보류' | '결재 요청';
export const REVIEW_STATUSES: readonly ReviewStatus[] = ['초안', '검토 중', '보류', '결재 요청'];

export interface ReviewRecord {
  review_id: string;
  item_id: string;
  item_name: string;
  /** Per item, counted by the server. */
  version: number;
  status: ReviewStatus;
  opinion: string;
  assumptions: Assumptions;
  /** The server's calculation at save time; never recalculated when the record is opened (#186). */
  result: Simulation;
  formula_version: string;
  as_of: string | null;
  saved_at: string;
}
