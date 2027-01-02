// 상품 인텔리전스 AI 해석 (DESIGN §14.3 4-2; AI01 item_interpretation mode, be #27).
// Asked only when the MD presses `AI 해석 보기` (2026-12-16 혜인 결정): one run takes about 15 s and ~10k tokens and the
// backend runs two at a time, so opening or switching items does not start one. Changing the item clears the result.
// 1/2: a saved interpretation (newest, from GET /v1/reports?item_id=) shows first — opening still never starts a run.
// Five panels in the DESIGN order, KPI-board style (`.ai-board`), labelled "AI 응답 · 검증 전".
import { useEffect, useId } from 'react';
import type { Interpretation, ReportListResponse, ResearchResponse } from '../../services/api/researchTypes';
import { useApi } from '../../hooks/useApi';
import { dateTimeText } from '../report/reportLogic';
import { AI_LABEL, EvidenceTable, evidenceNumbers, failedText, Limitations, NOT_VALIDATED, Exploring, Refs } from './ResearchView';
import { useResearch } from './useResearch';

export const PANELS: { key: keyof Interpretation; title: string }[] = [
  { key: 'key_findings', title: '핵심 발견' },
  { key: 'reasons_to_review', title: '검토해 볼 이유' },
  { key: 'concerns', title: '잠재 우려' },
  { key: 'info_needed', title: '추가로 필요한 정보' },
  { key: 'next_steps', title: '다음 조사 단계 제안' },
];

export function AiInterpretation({ itemId, itemName }: { itemId: string; itemName: string }) {
  const { run, start, reset, busy } = useResearch();

  useEffect(() => reset, [itemId, reset]);

  const ask = () => start({ mode: 'item_interpretation', item_ids: [itemId] }, itemName);
  // 1/2 혜인(멘토 피드백 4 'AI 해석 미리 생성'): 저장된 가장 최근 해석을 먼저 보여 줘요. 매일 새벽 미리 만들어 두면(be 배치)
  // 화면을 열자마자 보이고, 없으면 지금처럼 버튼으로 만들어요. 새로 만들면 그 결과가 저장된 해석 자리를 대신해요.
  const list = useApi<ReportListResponse>(`/reports?item_id=${itemId}&limit=20`);
  const savedId =
    list.state === 'ok'
      ? list.body.data.items.find((r) => r.mode === 'item_interpretation' && r.state === 'completed' && r.item_ids.includes(itemId))?.research_id ?? null
      : null;
  const saved = useApi<ResearchResponse>(savedId && run.phase === 'idle' ? `/reports/${savedId}` : null);
  const savedRun = saved.state === 'ok' && saved.body.data.result ? ({ phase: 'done', label: itemName, data: saved.body.data } as const) : null;
  const shown = run.phase === 'idle' && savedRun ? savedRun : run;

  return (
    <div className="ai-interp">
      <div className="ai-interp__bar">
        <button type="button" className="btn" onClick={ask} disabled={busy}>
          {shown.phase === 'done' || shown.phase === 'error' ? 'AI 해석 다시 만들기' : 'AI 해석 보기'}
        </button>
        <span className="small muted">
          {run.phase === 'idle' && savedRun
            ? `${dateTimeText(savedRun.data.created_at)}에 만들어 둔 해석이에요. 다시 만들면 지금 지표로 새로 써요(15초쯤).`
            : '누르면 위 지표를 근거로 AI가 해석해요. 15초쯤 걸려요.'}
        </span>
      </div>
      <InterpretationBody run={shown} />
    </div>
  );
}

export function InterpretationBody({ run }: { run: ReturnType<typeof useResearch>['run'] }) {
  const scope = useId();
  if (run.phase === 'idle') return null;
  if (run.phase === 'exploring') return <Exploring trace={run.trace} title="해석 중…" note="위 지표를 읽고 해석하고 있어요. 15초쯤 걸려요." />;
  if (run.phase === 'error') {
    return (
      <p className="rs-msg" role={run.unavailable ? undefined : 'alert'}>
        {run.message}
      </p>
    );
  }
  const r = run.data.result;
  if (run.data.state === 'failed' || !r) {
    return (
      <p className="rs-msg" role="alert">
        {failedText(run.data)}
      </p>
    );
  }
  const no = evidenceNumbers(r.evidence);
  return (
    <div aria-live="polite">
      <p className="ai-interp__label">
        <span className="sim-label">{AI_LABEL}</span>
      </p>
      {!r.validated ? <p className="rs-note">{NOT_VALIDATED}{r.fallback_reason ? ` (${r.fallback_reason})` : ''}</p> : null}
      {r.interpretation ? (
        <div className="ai-board">
          {PANELS.map((p) => (
            <div key={p.key} className={p.key === 'next_steps' ? 'ai-wide' : undefined}>
              <h3>{p.title}</h3>
              {r.interpretation![p.key].length ? (
                <ul>
                  {r.interpretation![p.key].map((e) => (
                    <li key={e.text}>
                      {e.text}
                      <Refs ids={e.evidence_ids} no={no} scope={scope} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="small muted">—</p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="rs-answer">{r.answer}</p>
      )}
      <EvidenceTable evidence={r.evidence} scope={scope} />
      <Limitations items={r.limitations} />
      <p className="small muted">이 해석은 구매 권고가 아니에요.</p>
    </div>
  );
}
