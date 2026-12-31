// AI 소싱 answers under the question box (AI01, be #27; DESIGN §14.6 report rules, §6.1 땅굴 로딩, `.sim-label`).
// 12/18 flow (main #157, 김한승 12/16): question → '탐험 중' (mole digs one gem per backend trace step) → answer
// (답변·후보·근거·한계) → memo revision, a new answer in the same thread. The draft/outline step comes with AI02 (12/23).
// Each answer carries "AI 응답 · 검증 전"; candidates link to Product Intelligence; the analytical APIs the AI read are
// gathered in one table (근거 자료·출처); limits are `주의` rows. Text and values are shown as the backend returns them.
import { dataYear, isoWeekText } from '../../components/charts/adapters';
import { useId, useState, type ReactNode } from 'react';
import { toHash } from '../../app/router';
import { DigLoader } from '../../components/common/DigLoader';
import type { EvidenceEntry, ResearchData, ResearchErrorCode, TraceStep } from '../../services/api/researchTypes';
import type { ResearchRun } from './runResearch';
import { MAX_NOTE_LENGTH, MAX_NOTES, type Turn } from './useResearch';

export const AI_LABEL = 'AI 응답 · 검증 전';
export const NOT_ADVICE = '데이터를 근거로 찾은 살펴볼 후보예요. 구매 추천이 아니에요.';
export const NO_CANDIDATES = '이 답에서 따로 짚은 후보 품목은 없어요.';
export const NOT_VALIDATED = 'AI 문장이 근거 값 확인을 통과하지 못해, 근거만 고정 문장으로 보여 줘요.';

export const ERROR_TEXT: Record<ResearchErrorCode, string> = {
  llm_not_configured: 'AI 연결 설정(서버 LLM 키)이 없어 답하지 못했어요.',
  llm_timeout: 'AI 응답이 늦어져 멈췄어요. 잠시 뒤 다시 시도해 주세요.',
  llm_provider_error: 'AI 서비스 오류로 답하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
  internal_error: '서버 오류로 탐험을 끝내지 못했어요.',
};

/** Screen names for the analytical APIs the AI read (`/v1/items/{id}/<path>`, `/v1/items`, `/v1/briefing`). */
const API_NAME: Record<string, string> = {
  market: '거래량·거래 성장률',
  'price-volatility': '가격 변동성',
  'price-index/monthly': '월별 가격 지수',
  interest: '지속 관심',
  onset: '관심 시작 주',
  evidence: '자료 충실도',
};

/**
 * A document the AI quoted (be #42, DA4 문서 검색): `source_api` starts with `documents/`, `item_id` and `period` are
 * null, and the document's own fields are in `fields`. Strings only; anything else is treated as missing.
 */
export interface DocFields {
  title: string;
  publisher: string | null;
  section: string | null;
  excerpt: string | null;
  url: string | null;
  documentDate: string | null;
  version: string | null;
  attribution: string | null;
}

export function docFields(e: EvidenceEntry): DocFields | null {
  if (!e.source_api.startsWith('documents/')) return null;
  const str = (k: string) => {
    const v = e.fields[k];
    return typeof v === 'string' && v.trim() !== '' ? v : null;
  };
  return {
    title: str('title') ?? e.source_api.slice('documents/'.length),
    publisher: str('publisher') ?? e.source,
    section: str('section'),
    excerpt: str('excerpt'),
    // Only https links open (be #42 comment, 2026-12-29): any other value shows the title as plain text.
    url: /^https:\/\//.test(str('url') ?? '') ? str('url') : null,
    documentDate: str('document_date'),
    version: str('version'),
    attribution: str('attribution'),
  };
}

export function evidenceName(e: EvidenceEntry): string {
  const doc = docFields(e);
  if (doc) return doc.title;
  if (e.source_api === '/v1/items') return '품목 목록';
  if (e.source_api === '/v1/briefing') return '이번 주 브리핑';
  const m = /^\/v1\/items\/[^/]+\/(.+)$/.exec(e.source_api);
  return (m && API_NAME[m[1]!]) ?? e.source_api;
}

export const STEP_NAMES = ['질문 이해', '자료 확인', '답 쓰기', '숫자 확인'];

/**
 * Steps finished, from the backend trace (entries are finished steps): 질문 이해 after `understand`, 자료 확인 after a
 * `tool` call, 답 쓰기 after `compose`, 숫자 확인 after `validate`.
 */
export function traceAt(trace: TraceStep[]): number {
  const last = trace.at(-1);
  if (!last) return 0;
  return { understand: 1, tool: 2, compose: 3, validate: 4 }[last.kind];
}

/** 탐험 중 card: the mole digs one gem per step (DESIGN §6.1). */
export function Exploring({ trace, title = '탐험 중…', note }: { trace: TraceStep[]; title?: string; note: string }) {
  return (
    <div className="rs-explore" role="status">
      <b>{title}</b>
      <span className="small muted">{note}</span>
      <DigLoader steps={STEP_NAMES} at={traceAt(trace)} />
    </div>
  );
}

/** Row id of an evidence entry, unique per answer (`scope` from useId), so answer 2's [1] goes to answer 2's table. */
export const evidenceRowId = (scope: string, evidenceId: string) => `${scope}-ev-${evidenceId}`;

/**
 * Reference marks [n] for evidence IDs, numbered by their row in the evidence table. Buttons, not `#…` links: the hash
 * router reads every hash as a screen address, so a link would open "없는 화면" and drop the answer (fe #53, 이선진).
 */
export function Refs({ ids, no, scope }: { ids: string[]; no: Map<string, number>; scope: string }) {
  const go = (id: string) => {
    const row = document.getElementById(evidenceRowId(scope, id));
    if (!row) return;
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row.classList.remove('rs-ev-hit');
    void row.offsetWidth;
    row.classList.add('rs-ev-hit');
  };
  return (
    <>
      {ids
        .filter((id) => no.has(id))
        .map((id) => (
          <button key={id} type="button" className="rs-ref" onClick={() => go(id)} aria-label={`근거 ${no.get(id)} 보기`}>
            [{no.get(id)}]
          </button>
        ))}
    </>
  );
}

export const evidenceNumbers = (evidence: EvidenceEntry[]) => new Map(evidence.map((e, i) => [e.evidence_id, i + 1]));

/** One `자료 충실도` cell in the report's evidence table (DQ01 status in DESIGN §7 words, with the server's reason under it). */
export interface EvidenceStatusCell {
  text: string;
  note: string | null;
}

interface EvidenceTableProps {
  evidence: EvidenceEntry[];
  scope: string;
  /** Report only (fe #64): a `자료 충실도` column from GET /v1/items/{id}/evidence. Left out in AI 소싱 answers. */
  status?: (e: EvidenceEntry) => EvidenceStatusCell | null;
  /** Lines under the table, e.g. the "data refreshed since the report" note. */
  footer?: ReactNode;
  /** False inside a report section that already has its own numbered title. */
  heading?: boolean;
}

export function EvidenceTable({ evidence, scope, status, footer, heading = true }: EvidenceTableProps) {
  if (!evidence.length) return null;
  return (
    <section className="rs-block">
      {heading && <h3>근거 자료·출처</h3>}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">번호</th>
              <th scope="col">근거</th>
              <th scope="col">품목</th>
              <th scope="col">출처</th>
              <th scope="col">기간</th>
              {status && <th scope="col">자료 충실도</th>}
            </tr>
          </thead>
          <tbody>
            {evidence.map((e, i) => {
              const doc = docFields(e);
              return doc ? (
                <tr key={e.evidence_id} id={evidenceRowId(scope, e.evidence_id)} data-evidence-kind="document">
                  <td>{i + 1}</td>
                  <td>
                    <DocTitle doc={doc} />
                  </td>
                  <td>—</td>
                  <td>
                    {doc.publisher ?? '—'}
                    {doc.attribution && <span className="rs-doc__sub">{doc.attribution}</span>}
                  </td>
                  <td>
                    {doc.documentDate ?? '—'}
                    {doc.version && <span className="rs-doc__sub">{doc.version}</span>}
                  </td>
                  {status && <td>—</td>}
                </tr>
              ) : (
                <tr key={e.evidence_id} id={evidenceRowId(scope, e.evidence_id)}>
                  <td>{i + 1}</td>
                  <td>{evidenceName(e)}</td>
                  <td>{typeof e.fields.item_name_ko === 'string' ? e.fields.item_name_ko : (e.item_id ?? '—')}</td>
                  <td>{e.source ?? '—'}</td>
                  <td>{e.period ? `${e.period.from} ~ ${e.period.to}` : '—'}</td>
                  {status && <StatusCell cell={status(e)} />}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {footer}
    </section>
  );
}

/**
 * 근거 cell for a document (be #42): the title, linked to the original in a new tab when the URL is https, the article or
 * section under it, and the quoted excerpt folded under `발췌 보기` (line breaks kept).
 */
function DocTitle({ doc }: { doc: DocFields }) {
  return (
    <>
      {doc.url ? (
        <a href={doc.url} target="_blank" rel="noopener noreferrer">
          {doc.title}
        </a>
      ) : (
        doc.title
      )}
      {doc.section && <span className="rs-doc__sub">{doc.section}</span>}
      {doc.excerpt && (
        <details className="rs-doc__excerpt">
          <summary>발췌 보기</summary>
          <p>{doc.excerpt}</p>
        </details>
      )}
    </>
  );
}

function StatusCell({ cell }: { cell: EvidenceStatusCell | null }) {
  if (!cell) return <td>—</td>;
  return (
    <td data-evidence-status={cell.text}>
      {cell.text}
      {cell.note && <span className="rs-status__why">{cell.note}</span>}
    </td>
  );
}

export function Limitations({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <section className="rs-block">
      <h3>리스크·한계</h3>
      <ul className="risk-list">
        {items.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </section>
  );
}

/** A finished run that has no result: the backend error, in plain words. */
export function failedText(d: ResearchData): string {
  if (!d.error) return '탐험을 끝내지 못했어요.';
  // internal_error carries a specific Korean sentence from the backend (for example a memo revision whose earlier
  // answer was dropped just before it ran, be #30), so show that one as is.
  if (d.error.code === 'internal_error' && d.error.message) return d.error.message;
  return ERROR_TEXT[d.error.code] ?? d.error.message;
}

interface AnswerProps {
  data: ResearchData;
  /** Report only: a block between the candidates and the evidence table (마케팅 분석 season bands). */
  afterCandidates?: ReactNode;
  status?: EvidenceTableProps['status'];
  evidenceFooter?: ReactNode;
}

/** 답변 → 살펴볼 후보 → (report blocks) → 근거 자료·출처 → 리스크·한계. Shared by AI 소싱 answers and the report page. */
export function Answer({ data, afterCandidates, status, evidenceFooter }: AnswerProps) {
  const scope = useId();
  const r = data.result;
  if (data.state === 'failed' || !r) {
    return (
      <p className="rs-msg" role="alert">
        {failedText(data)}
      </p>
    );
  }
  const no = evidenceNumbers(r.evidence);
  return (
    <>
      {!r.validated ? <p className="rs-note">{NOT_VALIDATED}{r.fallback_reason ? ` (${r.fallback_reason})` : ''}</p> : null}
      <p className="rs-answer">{isoWeekText(r.answer ?? '', dataYear(data))}</p>
      {r.outcome === 'answered' && !r.candidates.length ? (
        <section className="rs-block">
          <h3>살펴볼 후보</h3>
          <p className="small muted">{NO_CANDIDATES}</p>
        </section>
      ) : null}
      {r.outcome === 'answered' && r.candidates.length ? (
        <section className="rs-block">
          <h3>살펴볼 후보</h3>
          <ul className="rs-cands">
            {r.candidates.map((c) => (
              <li key={c.item_id}>
                <a className="rs-item" href={toHash('intel', c.item_id)}>
                  {c.item_name_ko}
                </a>
                <p>
                  {c.summary}
                  <Refs ids={c.evidence_ids} no={no} scope={scope} />
                </p>
              </li>
            ))}
          </ul>
          <p className="small muted">{NOT_ADVICE}</p>
        </section>
      ) : null}
      {afterCandidates}
      <EvidenceTable evidence={r.evidence} scope={scope} {...(status ? { status } : {})} footer={evidenceFooter} />
      <Limitations items={r.limitations} />
    </>
  );
}

function TurnBody({ run }: { run: ResearchRun }) {
  if (run.phase === 'idle') return null;
  if (run.phase === 'exploring') return <Exploring trace={run.trace} note="질문에 맞는 지표를 찾고 답을 쓰고 있어요. 10초쯤 걸려요." />;
  if (run.phase === 'error') {
    return (
      <p className="rs-msg" role={run.unavailable ? undefined : 'alert'}>
        {run.message}
      </p>
    );
  }
  return <Answer data={run.data} />;
}

/** Memos on the latest answer → a new answer that reflects them (1–5 memos, up to 300 characters each). */
export function MemoBox({ onRevise, busy }: { onRevise: (notes: string[]) => void; busy: boolean }) {
  const [notes, setNotes] = useState<string[]>(['']);
  const filled = notes.map((n) => n.trim()).filter(Boolean);
  const send = () => {
    if (!filled.length || busy) return;
    onRevise(filled);
    setNotes(['']);
  };
  return (
    <section className="rs-memo" aria-labelledby="rs-memo-title">
      <h3 id="rs-memo-title">메모 반영</h3>
      <p className="small muted">고치거나 더 보고 싶은 점을 적어 주세요.</p>
      {notes.map((n, i) => (
        <label key={i} className="rs-memo__row">
          <span className="small muted">메모 {i + 1}</span>
          <textarea
            rows={2}
            maxLength={MAX_NOTE_LENGTH}
            value={n}
            onChange={(e) => setNotes(notes.map((v, j) => (j === i ? e.target.value : v)))}
          />
        </label>
      ))}
      <div className="rs-memo__bar">
        <button type="button" className="btn" onClick={() => setNotes([...notes, ''])} disabled={notes.length >= MAX_NOTES}>
          메모 추가
        </button>
        <button type="button" className="btn rs-memo__send" onClick={send} disabled={!filled.length || busy}>
          메모 반영해서 새 답 받기
        </button>
        <span className="small muted">
          최대 {MAX_NOTES}개, 한 메모에 {MAX_NOTE_LENGTH}자까지
        </span>
      </div>
    </section>
  );
}

interface ResearchViewProps {
  turns: Turn[];
  onRevise: (notes: string[]) => void;
  busy: boolean;
}

export function ResearchView({ turns, onRevise, busy }: ResearchViewProps) {
  if (!turns.length) return null;
  const canRevise = turns.some((t) => t.run.phase === 'done' && !!t.run.data.result);
  return (
    <section className="research" aria-labelledby="rs-title" aria-live="polite">
      <div className="rs-head">
        <h2 id="rs-title">AI 소싱 답</h2>
      </div>
      <div className="rs-question">
        <span className="small muted">질문</span>
        <p>{turns[0]!.question}</p>
      </div>
      {turns.map((t, i) => (
        <article key={t.key} className="rs-turn" aria-label={`답 ${i + 1}`}>
          <div className="rs-turn__head">
            <h3>답 {i + 1}</h3>
            {t.run.phase === 'done' && t.run.data.result ? <span className="sim-label">{AI_LABEL}</span> : null}
          </div>
          {t.notes.length ? (
            <div className="rs-notes">
              <span className="small muted">반영한 메모</span>
              <ul>
                {t.notes.map((n, j) => (
                  <li key={j}>{n}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <TurnBody run={t.run} />
        </article>
      ))}
      {canRevise ? <MemoBox onRevise={onRevise} busy={busy} /> : null}
    </section>
  );
}
