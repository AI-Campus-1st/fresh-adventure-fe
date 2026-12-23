// AI sourcing research (AI01): POST /v1/research and GET /v1/research/{research_id}.
// Shape: be #27 `app/schemas/research.py` (API_SPEC v0.5 §3.2, 김한승; main #157). Two modes: a question, or the
// 상품 인텔리전스 AI 해석 of one item. The screen shows text and values as returned; it does not compute or rewrite
// analytical results (CLAUDE.md). Numbers in AI text are checked by the backend (`validated`).
import type { ApiEnvelope } from '../../components/charts/apiTypes';

/**
 * `draft` (초안 = 구성안) and `report` (리포트 생성하기) are the AI02 report steps: shape proposed by 김한승 in fe #64
 * (2026-12-22 07:02, corrected 07:04), not implemented yet (be `feat/ai02-report-draft`, PR by 12/23 12:00).
 */
export type ResearchMode = 'question' | 'item_interpretation' | 'draft' | 'report';

/** The screen shows '탐험 중' while queued or running. */
export type ResearchState = 'queued' | 'running' | 'completed' | 'failed';

export type ResearchOutcome = 'answered' | 'no_match' | 'insufficient_evidence' | 'out_of_scope' | 'unsupported';

export type ResearchErrorCode = 'llm_not_configured' | 'llm_timeout' | 'llm_provider_error' | 'internal_error';

export type ResearchRequest =
  | {
      mode: 'question';
      question: string;
      item_ids?: string[];
      /** Memo revision (main #157, 김한승 12/16): the earlier run whose result and evidence the AI rereads. */
      parent_research_id?: string;
      /** MD memos for the revision: 1–5 sentences, 1–300 characters each. Numbers in them count as given. */
      notes?: string[];
    }
  | { mode: 'item_interpretation'; item_ids: [string] }
  /** AI02 (API_SPEC 0.7 §3.4, be #35): the AI 소싱 question starts a draft; a report needs a completed draft or report. */
  | { mode: 'draft'; question: string; item_ids?: string[] }
  | { mode: 'report'; parent_research_id: string }
  /** 메모 반영 on a draft or report (API_SPEC 0.7 §3.4): `mode`, `question` and `item_ids` come from the parent. */
  | { parent_research_id: string; notes: string[] };

export interface TraceStep {
  step: number;
  kind: 'understand' | 'tool' | 'compose' | 'validate';
  tool: string | null;
  item_ids: string[];
  status: 'ok' | 'error';
  duration_ms: number;
  /** Tool steps with status `error`: `too_many_calls`, `invalid_arguments`, `unknown_tool`, or an API code (be #36). */
  error_code?: string | null;
}

export interface ResearchCandidate {
  item_id: string;
  item_name_ko: string;
  summary: string;
  evidence_ids: string[];
}

/** One analytical API call the AI used, e.g. `source_api` = `/v1/items/F01/market`. */
export interface EvidenceEntry {
  evidence_id: string;
  source_api: string;
  item_id: string | null;
  fields: Record<string, unknown>;
  period: { from: string; to: string } | null;
  source: string | null;
  fetched_at: string | null;
}

export interface InterpretationEntry {
  text: string;
  evidence_ids: string[];
}

/** AI 해석 for one item, in the DESIGN §14.3 4-2 panel order. */
export interface Interpretation {
  key_findings: InterpretationEntry[];
  reasons_to_review: InterpretationEntry[];
  concerns: InterpretationEntry[];
  info_needed: InterpretationEntry[];
  next_steps: InterpretationEntry[];
}

/** The 10 report sections, in this order (fe #64, titles from prototype-v2 `draftOutline`). */
export type ReportSectionKey =
  | 'summary'
  | 'comparison'
  | 'items'
  | 'business'
  | 'marketing'
  | 'grade'
  | 'evidence'
  | 'risks'
  | 'next_steps'
  | 'conclusion';

/** Who fills a section: the AI (8 sections), or the screen from GET /grade or `result.evidence` (fe #64 07:04). */
export type ReportSectionSource = 'ai' | 'grade_api' | 'evidence';

/** 초안 (구성안) section: what it will cover (`plan`) and the main facts it will use (`points`). */
export interface OutlineSection {
  key: ReportSectionKey;
  title: string;
  source: ReportSectionSource;
  plan: string;
  points: string[];
  item_ids: string[];
}

export interface ReportParagraph {
  text: string;
  evidence_ids: string[];
}

export interface ReportSection {
  key: ReportSectionKey;
  title: string;
  source: ReportSectionSource;
  /** Empty for `grade_api` and `evidence` sections. */
  paragraphs: ReportParagraph[];
  item_ids: string[];
}

/** `period` = 관찰 기간, computed by the server from the evidence periods; `understood` = 이렇게 이해했어요. */
export interface Outline {
  understood: string;
  period: { from: string; to: string } | null;
  sections: OutlineSection[];
}

export interface ReportBody {
  title: string;
  understood: string;
  period: { from: string; to: string } | null;
  sections: ReportSection[];
}

export interface ResearchResult {
  outcome: ResearchOutcome;
  /** AI01 answer; absent in `draft` and `report` records (fe #64). */
  answer?: string;
  candidates: ResearchCandidate[];
  evidence: EvidenceEntry[];
  limitations: string[];
  /** False when the AI text failed the number and evidence check and fixed text is shown instead. */
  validated: boolean;
  fallback_reason: string | null;
  /** Set in item_interpretation mode only. */
  interpretation?: Interpretation | null;
  /** `draft` mode only. */
  outline?: Outline | null;
  /** `report` mode only. */
  report?: ReportBody | null;
}

export interface ResearchData {
  research_id: string;
  mode: ResearchMode;
  question: string | null;
  item_ids: string[];
  /** Memo revision: the earlier run this one revises, and the MD memos (be #30). Older responses may omit them. */
  parent_research_id?: string | null;
  notes?: string[];
  state: ResearchState;
  created_at: string;
  updated_at: string;
  trace: TraceStep[];
  result: ResearchResult | null;
  error: { code: ResearchErrorCode; message: string } | null;
}

export type ResearchStartResponse = ApiEnvelope<{ research_id: string; state: ResearchState }>;
export type ResearchResponse = ApiEnvelope<ResearchData>;

/**
 * One saved run in GET /v1/reports (AI02, be #34 `ResearchSummary`): the record without trace, evidence, or answer.
 * GET /v1/reports/{research_id} returns the full record in the same shape as GET /v1/research/{id} (ResearchResponse);
 * its `meta.as_of` is the latest `fetched_at` of the evidence the report used (the report's 기준 시점, fe #64).
 */
export interface ReportSummary {
  research_id: string;
  mode: ResearchMode;
  question: string | null;
  item_ids: string[];
  parent_research_id: string | null;
  state: ResearchState;
  /** result.outcome when completed, else null. */
  outcome: ResearchOutcome | null;
  validated: boolean | null;
  created_at: string;
  updated_at: string;
}

export type ReportListResponse = ApiEnvelope<{ items: ReportSummary[]; next_cursor: string | null }>;
