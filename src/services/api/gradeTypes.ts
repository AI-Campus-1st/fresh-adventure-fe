// GET /v1/items/{item_id}/grade (SG01 v0.1, be #28; ANALYTICS v0.3 §2.7). [Proposed] path and fields: not in
// API_SPEC yet. Screens show these values as returned; `meta.notes` carries "명세 승인 전 · 경계 미확정" until
// the boundaries (D4/D5) are decided, and the screen keeps that note visible.
import type { ApiEnvelope } from '../../components/charts/apiTypes';
import type { EvidenceStatus } from './intelTypes';

export type GradeInputId = 'bs01' | 'bs02' | 'mk01_rel';
export type GradeDirection = 'higher_is_preferred' | 'lower_is_preferred';
/** PTS §8.2 presentation scheme (be #32). No grade → `status: 'na'`. */
export type GradeLevel = 'S' | 'A' | 'B' | 'C' | 'D';
/**
 * What the API may show after V4 (main #159 §6, be #37): `inputs_only` = (b), no grade and no composite score, the input
 * metrics and per-input percentiles stay; `score_only` = (a), no grade; `full` = everything. Missing on older backends
 * (before be #37), which means `full`.
 */
export type GradeDisplay = 'inputs_only' | 'score_only' | 'full';

export interface GradeComponent {
  input_id: GradeInputId;
  field: string;
  value: number | null;
  status: 'available' | 'na';
  na_reason: string | null;
  /** Position among the graded items (cohort E), 0–100, one decimal. */
  percentile: number | null;
  direction: GradeDirection;
  period: { from: string; to: string } | null;
  compared_with: { from: string; to: string } | null;
  evidence_status: EvidenceStatus | null;
  source: string | null;
  fetched_at: string | null;
}

export interface GradeFlag {
  input_id: GradeInputId;
  kind: 'partial_evidence' | 'caution';
  reason: string | null;
}

/** Model E screening (main #190, be #38) [Proposed]: exploratory thresholds, so `status_label` is always shown with it. */
export interface Screening {
  /** e2: pass|fail; e3: T1|T2|T3; e5: S–D. Screens show `label`, never this code. */
  level: string;
  label: string;
  meaning: string;
  /** Every threshold of the set (highest first) × the three inputs. */
  conditions: { input_id: GradeInputId; threshold: number; passed: boolean }[];
  /** The input(s) at the lowest percentile; more than one on a tie. */
  limiting_inputs: GradeInputId[];
  method_version: string;
  status_label: string;
}

/** Which inputs stand out (main #190, be #38) [Proposed]: not a level, not a recommendation. */
export interface SourcingProfile {
  kind: 'balanced' | 'combined' | 'single' | 'unclassified';
  inputs: GradeInputId[];
  name: string;
  note: string;
}

export interface GradeCohort {
  method_version: string;
  display?: GradeDisplay;
  /** Plain Korean for screens when something is hidden; null when `full`. */
  display_reason?: string | null;
  status: 'graded' | 'insufficient_cohort';
  cohort_size: number;
  min_cohort: number;
  cut_method: 'quantile' | 'fixed';
  levels: string[];
  constant_inputs: string[];
  inputs: { input_id: GradeInputId; field: string; direction: GradeDirection; weight: number | null }[]; // null under display inputs_only (be #37)
  /** Missing while be #38 is off (the default). */
  screening_enabled?: boolean;
  profile_enabled?: boolean;
}

export interface ItemGrade {
  item_id: string;
  item_name_ko: string;
  status: 'available' | 'na';
  na_codes: string[];
  /** Plain Korean for screens. */
  na_reason: string | null;
  grade: GradeLevel | null;
  /** Mean of the three percentiles, one decimal. */
  score: number | null;
  components: GradeComponent[];
  flags: GradeFlag[];
  /** Missing while be #38 is off; null when that part is off or the item is N/A. */
  screening?: Screening | null;
  profile?: SourcingProfile | null;
  cohort: GradeCohort;
  units: Record<string, string>;
}

export type GradeBody = ApiEnvelope<ItemGrade>;

/** GET /v1/grades: every item with the shared cohort. */
export interface Grades {
  cohort: GradeCohort;
  items: Omit<ItemGrade, 'cohort' | 'units'>[];
  units: Record<string, string>;
}
