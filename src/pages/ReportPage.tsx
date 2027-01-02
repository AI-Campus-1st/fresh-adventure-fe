// 리포트 (J09b, DESIGN §14.6): one saved AI sourcing run, opened from 기록 (GET /v1/reports/{research_id}, AI02 be #34).
// The body is the AI 소싱 answer (답변 → 살펴볼 후보 → 근거 자료·출처 → 리스크·한계) plus two report blocks that do
// not depend on the report's section shape (fe #64):
// - 마케팅 분석: a season band per item from today's /items and /onset, one legend and caption under them;
// - `자료 충실도` column from each item's GET /evidence.
// Both use today's data, so when it is newer than the report (`meta.as_of`), the page says so (REFRESHED_NOTE).
// AI02 records (API_SPEC 0.7 §3.4, be #35; shape agreed on fe #64): `mode: "draft"` → 초안 (구성안) + 리포트 생성하기 — 12/31부터 답을 찾은 초안은 자동으로 리포트로 넘어가요(autoReport),
// `mode: "report"` → the 10 numbered sections (ReportDoc). AI01 records (`question`) keep the answer layout.
// A record still queued or running is polled every 1.5 s, so a report opened right after 리포트 생성하기 fills in.
// On a completed draft or report: 수정 메모 — drag a sentence or write a memo on the whole document, collect them in the
// basket, and send them as 메모 반영 (API_SPEC 0.7 §3.4) → a new draft or report of the same mode, opened at once.
import { setCandidates } from '../features/compare/pending';
import { NextAction } from '../components/common/NextAction';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toHash } from '../app/router';
import type { EvidenceResponse, ItemsResponse } from '../components/charts';
import { useApi, useApiMany, type Loaded } from '../hooks/useApi';
import { ApiError, apiGet } from '../services/api/client';
import { NoReportView, OutlineView, ReportDoc } from '../features/report/ReportDoc';
import { ReportBands } from '../features/report/ReportBands';
import {
  REFRESHED_NOTE,
  STATUS_NOW_NOTE,
  dateTimeText,
  evidenceStatusCell,
  refreshedSince,
  reportItemIds,
  reportTitle,
} from '../features/report/reportLogic';
import { AI_LABEL, Answer, Exploring } from '../features/research/ResearchView';
import { PdfBlock, PdfButton } from '../components/common/PdfSave';
import { GemButton } from '../features/favorites/GemButton';
import { useFavorites } from '../features/favorites/favorites';
import { setFromReport } from '../features/memo/ReportFocus';
import { MemoLayer } from '../features/memo/MemoLayer';
import { saveMemos } from '../features/memo/memoLogic';
import { PARENT_MISSING } from '../features/research/runResearch';
import { startRevision } from '../features/research/startDraft';
import { ERROR_TEXT } from '../features/research/ResearchView';
import type { ResearchErrorCode } from '../services/api/researchTypes';
import { autoReportable, reportFor, retryReport } from '../features/research/autoReport';
import type { ResearchResponse } from '../services/api/researchTypes';
import '../features/intel/intel.css';
import '../features/research/research.css';
import '../features/report/report.css';

const POLL_MS = 1500;

/** GET /reports/{id}; while the record is queued or running, fetch it again every 1.5 s (no loading flash). */
function useReport(researchId: string | null): Loaded<ResearchResponse> {
  const [result, setResult] = useState<Loaded<ResearchResponse>>(researchId ? { state: 'loading' } : { state: 'idle' });
  useEffect(() => {
    if (!researchId) {
      setResult({ state: 'idle' });
      return;
    }
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const path = `/reports/${encodeURIComponent(researchId)}`;
    const load = () => {
      apiGet<ResearchResponse>(path, { signal: ctrl.signal })
        .then((body) => {
          if (ctrl.signal.aborted) return;
          setResult({ state: 'ok', body });
          if (body.data.state === 'queued' || body.data.state === 'running') timer = setTimeout(load, POLL_MS);
        })
        .catch((e: unknown) => {
          if (ctrl.signal.aborted) return;
          setResult({ state: 'error', status: e instanceof ApiError ? e.status : null, message: e instanceof Error ? e.message : String(e) });
        });
    };
    setResult({ state: 'loading' });
    load();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [researchId]);
  return result;
}

export function ReportPage({ researchId }: { researchId: string | null }) {
  const report = useReport(researchId);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [revising, setRevising] = useState(false);
  const [reviseError, setReviseError] = useState<string | null>(null);
  const docRef = useRef<HTMLDivElement>(null);
  const favorites = useFavorites();
  useEffect(() => {
    setGenerating(false);
    setGenerateError(null);
    setRevising(false);
    setReviseError(null);
  }, [researchId]);
  const items = useApi<ItemsResponse>('/items');
  const data = report.state === 'ok' ? report.body.data : null;
  const itemIds = useMemo(() => (data ? reportItemIds(data) : []), [data]);
  const evPaths = useMemo(() => itemIds.map((id) => `/items/${encodeURIComponent(id)}/evidence`), [itemIds]);
  const evidence = useApiMany<EvidenceResponse>(evPaths);
  // 12/31 혜인: 초안 단계 없애기 — 답을 찾은 초안이 끝나면 바로 리포트로 넘어가요(features/research/autoReport).
  const autoId = data && autoReportable(data) ? data.research_id : null;
  useEffect(() => {
    if (!autoId) return;
    let live = true;
    reportFor(autoId)
      .then((rid) => live && window.location.replace(toHash('report', rid)))
      .catch((e: unknown) => live && setGenerateError(`리포트를 만들지 못했어요. (${e instanceof Error ? e.message : String(e)})`));
    return () => {
      live = false;
    };
  }, [autoId]);

  if (!researchId) {
    return (
      <p className="rs-msg">
        열 리포트가 없어요. <a href={toHash('history')}>기록</a>에서 골라 주세요.
      </p>
    );
  }
  if (report.state === 'loading' || report.state === 'idle') return <p className="muted">리포트를 불러오는 중이에요.</p>;
  if (report.state === 'error') {
    return (
      <p className="load-error" role="alert">
        {report.status === 404 ? '이 리포트를 찾지 못했어요. 지워졌거나 주소가 잘못됐어요.' : `리포트를 불러오지 못했어요. (${report.message})`}{' '}
        <a href={toHash('history')}>기록으로</a>
      </p>
    );
  }

  const d = report.body.data;
  // 자동으로 잇다가 실패했을 때만 보이는 '리포트 생성하기'(다시 시도).
  const generate = () => {
    setGenerating(true);
    setGenerateError(null);
    reportFor(d.research_id)
      .then((rid) => window.location.replace(toHash('report', rid)))
      .catch((e: unknown) => {
        setGenerating(false);
        setGenerateError(`리포트를 만들지 못했어요. (${e instanceof Error ? e.message : String(e)})`);
      });
  };
  // 리포트 쓰기가 실패했을 때(AI 시간 초과 등) 같은 초안에서 다시 만들어요 (1/2).
  const retry = () => {
    if (!d.parent_research_id) return;
    setGenerating(true);
    setGenerateError(null);
    retryReport(d.parent_research_id)
      .then((rid) => window.location.replace(toHash('report', rid)))
      .catch((e: unknown) => {
        setGenerating(false);
        setGenerateError(`리포트를 만들지 못했어요. (${e instanceof Error ? e.message : String(e)})`);
      });
  };
  const revise = (notes: string[]) => {
    setRevising(true);
    setReviseError(null);
    startRevision(d.research_id, notes)
      .then((id) => {
        saveMemos(d.research_id, []);
        window.location.hash = toHash('report', id);
      })
      .catch((e: unknown) => {
        setRevising(false);
        setReviseError(
          e instanceof ApiError && e.code === 'research_not_found'
            ? PARENT_MISSING
            : `메모를 반영하지 못했어요. (${e instanceof Error ? e.message : String(e)})`,
        );
      });
  };
  const canFavorite = d.state === 'completed' && d.mode === 'report' && !!d.result?.report;
  const canRevise = d.state === 'completed' && !!d.result && (d.mode === 'draft' || d.mode === 'report');
  const reportAsOf = report.body.meta.as_of;
  const currentAsOf = items.state === 'ok' ? items.body.meta.as_of : null;
  const refreshed = refreshedSince(reportAsOf, currentAsOf);
  const refreshedLine = refreshed ? (
    <p className="rp-refreshed" role="note" data-testid="report-refreshed">
      {REFRESHED_NOTE} (리포트 {reportAsOf?.slice(0, 10)} · 지금 {currentAsOf?.slice(0, 10)})
    </p>
  ) : null;
  const itemName = (id: string) => (items.state === 'ok' ? items.body.data.find((x) => x.item_id === id)?.item_name_ko : undefined);
  const title = reportTitle({ ...d, reportTitle: d.result?.report?.title }, d.item_ids[0] ? itemName(d.item_ids[0]) : undefined);
  const evOf = (id: string | null) => {
    if (!id) return null;
    const r = evidence.get(`/items/${encodeURIComponent(id)}/evidence`);
    return r?.state === 'ok' ? r.body : null;
  };

  return (
    <article className="rp" data-testid="report">
      <p className="rp-back">
        <a href={toHash('history')}>‹ 기록</a>
      </p>
      <header className="rp-head">
        <div>
          <h1 className="rp-title">
            {title}
            {/* 즐겨찾기: completed reports only, never drafts (DESIGN §6). */}
            {canFavorite && (
              <GemButton
                className="title-star"
                on={favorites.has(d.research_id)}
                onToggle={() => favorites.toggle({ research_id: d.research_id, title, question: d.question })}
              />
            )}
          </h1>
          <p className="sub">
            <span className="sim-label">{AI_LABEL}</span> 작성 {dateTimeText(d.created_at)}
          </p>
        </div>
        <div className="rp-head__side">
          {reportAsOf && (
            <p className="page-month">
              데이터 기준 <b>{reportAsOf.slice(0, 10)}</b>
            </p>
          )}
          {/* 1/2 혜인: 상품 인텔리전스처럼 PDF로 저장 (브라우저 인쇄 → PDF). 버튼·메모 칸·11번가 글은 인쇄에서 빠져요. */}
          {canFavorite && (
            <PdfButton />
          )}
        </div>
      </header>
      {/* Drafts and reports show their memos in the cream box (ReportIntro); AI01 answers keep this block. */}
      {d.notes && d.notes.length > 0 && d.mode !== 'draft' && d.mode !== 'report' && (
        <section className="rs-block rp-notes">
          <h3>반영한 메모</h3>
          <ul>
            {d.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>
      )}
      {/* 12/31 혜인: 리포트 안 품목·비교 링크로 나가면 어느 리포트에서 왔는지 남겨요 → 인텔·후보 비교에서 단 메모가 이 리포트로 와요. */}
      <div
        ref={docRef}
        onClickCapture={(e) => {
          const a = (e.target as Element).closest('a');
          const h = a?.getAttribute('href') ?? '';
          if (d.state === 'completed' && (h.startsWith('#/intel') || h.startsWith('#/compare'))) setFromReport({ id: d.research_id, title });
        }}
      >
        {d.state === 'queued' || d.state === 'running' ? (
          d.mode === 'report' ? (
            <Exploring trace={d.trace} title="리포트를 작성하고 있어요…" note="잡은 구성대로 10개 섹션의 내용을 채우고 있어요." />
          ) : d.mode === 'draft' ? (
            <Exploring
              trace={d.trace}
              title="리포트를 만들고 있어요…"
              note="질문에 맞는 지표를 찾고 10개 섹션 구성을 잡고 있어요. 다 되면 이어서 내용을 채워요. 1~2분쯤 걸려요."
            />
          ) : (
            <Exploring trace={d.trace} note="질문을 해석하고 있어요. 끝나면 여기에 바로 보여요." />
          )
        ) : autoId && !generateError ? (
          <Exploring trace={d.trace} title="리포트를 작성하고 있어요…" note="구성을 잡았어요. 이제 10개 섹션의 내용을 채워요." />
        ) : d.state === 'completed' && d.mode === 'draft' && d.result?.outline && d.result.outcome !== 'answered' ? (
          <NoReportView data={d} />
        ) : d.state === 'completed' && d.mode === 'draft' && d.result?.outline ? (
          <OutlineView data={d} onGenerate={generate} generating={generating} generateError={generateError} />
        ) : d.state === 'completed' && d.mode === 'report' && d.result?.report ? (
          <ReportDoc
            data={d}
            items={items}
            status={(e) => evidenceStatusCell(e, evOf(e.item_id))}
            evidenceFooter={<p className="muted small">{STATUS_NOW_NOTE}</p>}
            refreshedLine={refreshedLine}
          />
        ) : d.state === 'failed' && d.mode === 'report' && d.parent_research_id ? (
          <div className="rs-note" role="alert" data-testid="report-failed">
            <b>리포트를 다 쓰지 못했어요.</b> {ERROR_TEXT[d.error?.code as ResearchErrorCode] ?? d.error?.message ?? '잠시 뒤 다시 시도해 주세요.'}{' '}
            <button type="button" className="btn btn-strong" onClick={retry} disabled={generating}>
              {generating ? '다시 만드는 중…' : '다시 만들기'}
            </button>
            {generateError && (
              <span className="load-error" role="alert">
                {' '}
                {generateError}
              </span>
            )}
          </div>
        ) : (
          <Answer
            data={d}
            afterCandidates={<ReportBands itemIds={itemIds} items={items} asOfLine={refreshedLine} />}
            status={(e) => evidenceStatusCell(e, evOf(e.item_id))}
            evidenceFooter={
              <>
                <p className="muted small">{STATUS_NOW_NOTE}</p>
                {/* The refreshed line goes under the season bands (DESIGN §14.6); here only when there are no bands. */}
                {itemIds.length === 0 && refreshedLine}
              </>
            }
          />
        )}
        {/* 12/31: 도입 검토하기는 결론 구역에 있어서 여기서는 빼고, 여러 품목일 때 후보 비교로 여는 것만 남겨요. */}
        {d.state === 'completed' && d.mode === 'report' && d.result?.report && itemIds.length > 1 ? (
          <NextAction title={`${itemIds.length}개 품목 나란히 보기`} text="후보 비교에서 열면 리포트 품목이 담긴 채로 열려요.">
            <a className="btn primary" href={toHash('compare')} onClick={() => setCandidates(itemIds)}>
              후보 비교에서 열기 ({Math.min(itemIds.length, 4)}개)
            </a>
          </NextAction>
        ) : null}
        {canFavorite && <PdfBlock className="pdf-block--end" what="이 리포트를 그대로 파일로 남겨요. 팀장 보고나 회의 자료로 보낼 때 써요. 버튼·메모 칸은 파일에 들어가지 않아요." />}
      </div>
      {canRevise && (
        <MemoLayer
          scope={docRef}
          researchId={d.research_id}
          kind="리포트"
          onSend={revise}
          busy={revising}
          error={reviseError}
          askCur={itemIds}
        />
      )}
    </article>
  );
}
