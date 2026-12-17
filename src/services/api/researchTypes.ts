// AI sourcing research (AI01): POST /v1/research and GET /v1/research/{research_id}.
// Shape: be #27 `app/schemas/research.py` (API_SPEC v0.5 §3.2, 김한승; main #157). Two modes: a question, or the
// 상품 인텔리전스 AI 해석 of one item. The screen shows text and values as returned; it does not compute or rewrite
// analytical results (CLAUDE.md). Numbers in AI text are checked by the backend (`validated`).
import type { ApiEnvelope } from '../../components/charts/apiTypes';

export type ResearchMode = 'question' | 'item_interpretation';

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
  | { mode: 'item_interpretation'; item_ids: [string] };

export interface TraceStep {
  step: number;
  kind: 'understand' | 'tool' | 'compose' | 'validate';
  tool: string | null;
  item_ids: string[];
  status: 'ok' | 'error';
  duration_ms: number;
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

export interface ResearchResult {
  outcome: ResearchOutcome;
  answer: string;
  candidates: ResearchCandidate[];
  evidence: EvidenceEntry[];
  limitations: string[];
  /** False when the AI text failed the number and evidence check and fixed text is shown instead. */
  validated: boolean;
  fallback_reason: string | null;
  /** Set in item_interpretation mode only. */
  interpretation: Interpretation | null;
}

export interface ResearchData {
  research_id: string;
  mode: ResearchMode;
  question: string | null;
  item_ids: string[];
  state: ResearchState;
  created_at: string;
  updated_at: string;
  trace: TraceStep[];
  result: ResearchResult | null;
  error: { code: ResearchErrorCode; message: string } | null;
}

export type ResearchStartResponse = ApiEnvelope<{ research_id: string; state: ResearchState }>;
export type ResearchResponse = ApiEnvelope<ResearchData>;
