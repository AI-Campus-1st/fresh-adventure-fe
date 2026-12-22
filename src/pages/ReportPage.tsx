// 리포트 (J09b, DESIGN §14.6): one saved AI sourcing run, opened from 기록 (GET /v1/reports/{research_id}, AI02 be #34).
// The body is the AI 소싱 answer (답변 → 살펴볼 후보 → 근거 자료·출처 → 리스크·한계) plus two report blocks that do
// not depend on the report's section shape (fe #64):
// - 마케팅 분석: a season band per item from today's /items and /onset, one legend and caption under them;
// - `근거 상태` column from each item's GET /evidence.
// Both use today's data, so when it is newer than the report (`meta.as_of`), the page says so (REFRESHED_NOTE).
// AI02 records (fe #64, [Proposed] shape, 김한승 07:04): `mode: "draft"` → 초안 (구성안) + 리포트 생성하기,
// `mode: "report"` → the 10 numbered sections (ReportDoc). AI01 records (`question`) keep the answer layout.
// A record still queued or running is polled every 1.5 s, so a report opened right after 리포트 생성하기 fills in.
import { useEffect, useMemo, useState } from 'react';
import { toHash } from '../app/router';
import type { EvidenceResponse, ItemsResponse } from '../components/charts';
import { useApi, useApiMany, type Loaded } from '../hooks/useApi';
import { ApiError, apiGet, apiPost } from '../services/api/client';
import { OutlineView, ReportDoc } from '../features/report/ReportDoc';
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
import type { ResearchRequest, ResearchResponse, ResearchStartResponse } from '../services/api/researchTypes';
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
  useEffect(() => {
    setGenerating(false);
    setGenerateError(null);
  }, [researchId]);
  const items = useApi<ItemsResponse>('/items');
  const data = report.state === 'ok' ? report.body.data : null;
  const itemIds = useMemo(() => (data ? reportItemIds(data) : []), [data]);
  const evPaths = useMemo(() => itemIds.map((id) => `/items/${encodeURIComponent(id)}/evidence`), [itemIds]);
  const evidence = useApiMany<EvidenceResponse>(evPaths);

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
  const generate = () => {
    // [Proposed] request body (fe #64 question 1): changes with 김한승's answer.
    const body: ResearchRequest = { mode: 'report', parent_research_id: d.research_id };
    setGenerating(true);
    setGenerateError(null);
    apiPost<ResearchStartResponse>('/research', body)
      .then((res) => {
        window.location.hash = toHash('report', res.data.research_id);
      })
      .catch((e: unknown) => {
        setGenerating(false);
        setGenerateError(`리포트를 만들지 못했어요. (${e instanceof Error ? e.message : String(e)})`);
      });
  };
  const reportAsOf = report.body.meta.as_of;
  const currentAsOf = items.state === 'ok' ? items.body.meta.as_of : null;
  const refreshed = refreshedSince(reportAsOf, currentAsOf);
  const refreshedLine = refreshed ? (
    <p className="rp-refreshed" role="note" data-testid="report-refreshed">
      {REFRESHED_NOTE} (리포트 {reportAsOf?.slice(0, 10)} · 지금 {currentAsOf?.slice(0, 10)})
    </p>
  ) : null;
  const itemName = (id: string) => (items.state === 'ok' ? items.body.data.find((x) => x.item_id === id)?.item_name_ko : undefined);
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
            {reportTitle({ ...d, reportTitle: d.result?.report?.title }, d.item_ids[0] ? itemName(d.item_ids[0]) : undefined)}
          </h1>
          <p className="sub">
            <span className="sim-label">{AI_LABEL}</span> 작성 {dateTimeText(d.created_at)}
          </p>
        </div>
        {reportAsOf && (
          <p className="page-month">
            데이터 기준 <b>{reportAsOf.slice(0, 10)}</b>
          </p>
        )}
      </header>
      {d.notes && d.notes.length > 0 && (
        <section className="rs-block rp-notes">
          <h3>반영한 메모</h3>
          <ul>
            {d.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>
      )}
      {d.state === 'queued' || d.state === 'running' ? (
        d.mode === 'report' ? (
          <Exploring trace={d.trace} title="리포트를 작성하고 있어요…" note="초안 구성대로 10개 섹션의 내용을 채우고 있어요." />
        ) : (
          <Exploring trace={d.trace} note="질문을 해석하고 있어요. 끝나면 여기에 바로 보여요." />
        )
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
    </article>
  );
}
