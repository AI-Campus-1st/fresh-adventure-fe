// AI sourcing answer under the question box (AI01; DESIGN §14.6 report rules, §6 `.steps`, `.sim-label`).
// Order: question box → '탐험 중' steps → answer. The answer carries "AI 응답 · 검증 전" (김한승, main #157), candidates
// link to Product Intelligence, sources are gathered in one table (근거 자료·출처), and limits are `주의` rows.
// Text and values are shown as the backend returns them.
import { toHash } from '../../app/router';
import type { ResearchCitation, ResearchData, ResearchOutcome, ResearchState } from '../../services/api/researchTypes';
import type { ResearchRun } from './runResearch';

export const AI_LABEL = 'AI 응답 · 검증 전';
export const NOT_ADVICE = '데이터를 근거로 찾은 살펴볼 후보예요. 구매 추천이 아니에요.';

/** Fallback copy when the backend sends no message for an outcome. */
export const OUTCOME_TEXT: Record<Exclude<ResearchOutcome, 'matches'>, string> = {
  no_match: '조건에 맞는 품목을 찾지 못했어요.',
  insufficient_evidence: '근거가 부족해서 답하지 않았어요.',
  unsupported: '이 질문은 지금 답할 수 없어요.',
};

const STEPS = ['질문 받기', '자료 탐험', '답 정리'];

/** Which step is in progress: before the first answer → 0, queued → 1 waiting, running → 1. */
function stepOf(state: ResearchState | null): number {
  return state === null ? 0 : 1;
}

function Steps({ state }: { state: ResearchState | null }) {
  const at = stepOf(state);
  return (
    <ol className="steps" style={{ ['--n' as string]: STEPS.length }}>
      {STEPS.map((s, i) => (
        <li key={s} className={i < at ? 'done' : i === at ? 'active' : ''} aria-current={i === at ? 'step' : undefined}>
          {s}
          {i < at ? ' ✓' : ''}
        </li>
      ))}
    </ol>
  );
}

function Sources({ citations }: { citations: ResearchCitation[] }) {
  if (!citations.length) return null;
  return (
    <section className="rs-block" aria-labelledby="rs-src">
      <h3 id="rs-src">근거 자료·출처</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">번호</th>
              <th scope="col">근거</th>
              <th scope="col">출처</th>
              <th scope="col">기간</th>
            </tr>
          </thead>
          <tbody>
            {citations.map((c, i) => (
              <tr key={c.citation_id} id={`rs-cite-${c.citation_id}`}>
                <td>{i + 1}</td>
                <td>{c.url ? <a href={c.url} target="_blank" rel="noreferrer">{c.label}</a> : c.label}</td>
                <td>{c.source}</td>
                <td>{c.period ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Answer({ data }: { data: ResearchData }) {
  const no = new Map(data.citations.map((c, i) => [c.citation_id, i + 1]));
  if (data.state === 'failed') {
    return (
      <p className="rs-msg" role="alert">
        탐험을 끝내지 못했어요.{data.error ? ` (${data.error})` : ''}
      </p>
    );
  }
  const outcome = data.outcome ?? 'matches';
  return (
    <>
      {outcome !== 'matches' || !data.candidates.length ? (
        <p className="rs-msg">{data.message ?? OUTCOME_TEXT[outcome === 'matches' ? 'no_match' : outcome]}</p>
      ) : (
        <section className="rs-block" aria-labelledby="rs-cand">
          <h3 id="rs-cand">살펴볼 후보</h3>
          <ul className="rs-cands">
            {data.candidates.map((c) => (
              <li key={c.item_id}>
                <a className="rs-item" href={toHash('intel', c.item_id)}>
                  {c.item_name_ko}
                </a>
                <p>
                  {c.summary}
                  {c.citation_ids
                    .filter((id) => no.has(id))
                    .map((id) => (
                      <a key={id} className="rs-ref" href={`#rs-cite-${id}`} aria-label={`근거 ${no.get(id)}`}>
                        [{no.get(id)}]
                      </a>
                    ))}
                </p>
              </li>
            ))}
          </ul>
          <p className="small muted">{NOT_ADVICE}</p>
        </section>
      )}
      <Sources citations={data.citations} />
      {data.limitations.length ? (
        <section className="rs-block" aria-labelledby="rs-lim">
          <h3 id="rs-lim">리스크·한계</h3>
          {data.limitations.map((l) => (
            <p key={l} className="caution">
              <span className="caution__badge">주의</span>
              <span>{l}</span>
            </p>
          ))}
        </section>
      ) : null}
    </>
  );
}

export function ResearchView({ run }: { run: ResearchRun }) {
  if (run.phase === 'idle') return null;
  return (
    <section className="research" aria-labelledby="rs-title" aria-live="polite">
      <div className="rs-head">
        <h2 id="rs-title">AI 소싱 답</h2>
        {run.phase === 'done' ? <span className="sim-label">{AI_LABEL}</span> : null}
      </div>
      <div className="rs-question">
        <span className="small muted">질문</span>
        <p>{run.question}</p>
      </div>
      {run.phase === 'exploring' ? (
        <div className="rs-explore">
          <b>탐험 중…</b>
          <span className="small muted">질문에 맞는 지표와 문서를 찾고 있어요.</span>
          <Steps state={run.state} />
        </div>
      ) : run.phase === 'error' ? (
        <p className="rs-msg" role={run.unavailable ? undefined : 'alert'}>
          {run.message}
        </p>
      ) : (
        <Answer data={run.data} />
      )}
    </section>
  );
}
