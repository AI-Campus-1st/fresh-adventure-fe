// AI sourcing research (AI01): POST /v1/research and GET /v1/research/{id} (API_SPEC §3–§4, be AI_CONTEXT §1).
// [Provisional] The response shape is not fixed yet: 김한승 posts it in main #157 by 12/17 morning. These names follow
// API_SPEC wording (state, candidates, citations, limitations) and are renamed to match his shape when it arrives.
// The screen shows the text and values as returned; it does not compute or rewrite analytical results (CLAUDE.md).
import type { ApiEnvelope } from '../../components/charts/apiTypes';

/** API_SPEC §4: research states. The screen shows '탐험 중' while queued or running. */
export type ResearchState = 'queued' | 'running' | 'completed' | 'failed';

/** API_SPEC §4: a completed research tells matches, no matches, and insufficient evidence apart; unsupported intents get copy. */
export type ResearchOutcome = 'matches' | 'no_match' | 'insufficient_evidence' | 'unsupported';

export interface ResearchCitation {
  citation_id: string;
  /** What the evidence is (indicator, document title). */
  label: string;
  source: string;
  /** Observation period as text, or null when it does not apply (for example a document). */
  period: string | null;
  url: string | null;
}

export interface ResearchCandidate {
  item_id: string;
  item_name_ko: string;
  /** AI-written explanation of the backend values; numbers inside are checked by the backend (AI_CONTEXT §1 step 5). */
  summary: string;
  citation_ids: string[];
}

export interface ResearchStartData {
  research_id: string;
  state: ResearchState;
}

export interface ResearchData {
  research_id: string;
  question: string;
  state: ResearchState;
  /** Set when `state` is `completed`. */
  outcome: ResearchOutcome | null;
  /** Explanatory copy for no match, insufficient evidence, or unsupported questions. */
  message: string | null;
  candidates: ResearchCandidate[];
  citations: ResearchCitation[];
  limitations: string[];
  /** Set when `state` is `failed`. */
  error: string | null;
}

export type ResearchStartResponse = ApiEnvelope<ResearchStartData>;
export type ResearchResponse = ApiEnvelope<ResearchData>;
