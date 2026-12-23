// 기록 (DESIGN §13.1): AI 소싱 runs saved by the backend (GET /v1/reports, AI02 be #34), newest first. Each row opens
// the report (#/report/{research_id}). `더 보기` asks for the next page with the opaque `next_cursor`.
import { useEffect, useState } from 'react';
import { EmptyScene } from '../components/common/EmptyScene';
import { PageHead } from '../components/common/PageHead';
import { toHash } from '../app/router';
import type { ItemsResponse } from '../components/charts';
import { useApi } from '../hooks/useApi';
import { apiGet } from '../services/api/client';
import { MODE_TAG, dateTimeText, reportTitle, summaryState } from '../features/report/reportLogic';
import type { ReportListResponse, ReportSummary } from '../services/api/researchTypes';
import '../features/intel/intel.css';
import '../features/report/report.css';

export const PAGE_SIZE = 20;

export function HistoryPage() {
  const first = useApi<ReportListResponse>(`/reports?limit=${PAGE_SIZE}`);
  const items = useApi<ItemsResponse>('/items');
  const [more, setMore] = useState<ReportSummary[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  useEffect(() => {
    if (first.state === 'ok') {
      setMore([]);
      setCursor(first.body.data.next_cursor);
    }
  }, [first]);

  const loadMore = () => {
    if (!cursor) return;
    setLoadingMore(true);
    setMoreError(null);
    apiGet<ReportListResponse>(`/reports?limit=${PAGE_SIZE}&cursor=${encodeURIComponent(cursor)}`)
      .then((b) => {
        setMore((m) => [...m, ...b.data.items]);
        setCursor(b.data.next_cursor);
      })
      .catch((e: unknown) => setMoreError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoadingMore(false));
  };

  const head = <PageHead icon="spiral_notepad.png" title="기록" description="AI 소싱에서 시작한 대화와 그 대화에서 만든 리포트예요." />;
  if (first.state === 'loading' || first.state === 'idle') {
    return (
      <>
        {head}
        <p className="muted">기록을 불러오는 중이에요.</p>
      </>
    );
  }
  if (first.state === 'error') {
    return (
      <>
        {head}
        <p className="load-error" role="alert">
          기록을 불러오지 못했어요. ({first.message})
        </p>
      </>
    );
  }
  const rows = [...first.body.data.items, ...more];
  if (!rows.length) {
    return (
      <>
        {head}
        <EmptyScene>
          아직 대화가 없어요. <a href={toHash('ai')}>AI 소싱</a>에서 질문하면 여기에 기록돼요.
        </EmptyScene>
      </>
    );
  }
  const name = (id: string) => (items.state === 'ok' ? (items.body.data.find((x) => x.item_id === id)?.item_name_ko ?? id) : id);
  return (
    <>
      {head}
      <ul className="hist-list" data-testid="history-list">
        {rows.map((r) => (
          <li key={r.research_id} className="hist-row">
            <span className="hist-head">
              {MODE_TAG[r.mode] && (
                <span className="hist-tag" data-mode={r.mode}>
                  {MODE_TAG[r.mode]}
                </span>
              )}
              <a className="hist-title" href={toHash('report', r.research_id)}>
                {reportTitle(r, r.item_ids[0] ? name(r.item_ids[0]) : undefined)}
              </a>
            </span>
            <span className="hist-meta">
              {dateTimeText(r.created_at)} · {summaryState(r)}
              {/* A report's parent is its draft (리포트 생성하기), not a memo revision. */}
              {r.parent_research_id && (r.mode === 'question' || r.mode === 'draft') ? ' · 메모 반영' : ''}
              {r.item_ids.length > 0 ? ` · ${r.item_ids.map(name).join(', ')}` : ''}
            </span>
          </li>
        ))}
      </ul>
      {cursor && (
        <button type="button" className="btn hist-more" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? '불러오는 중…' : '더 보기'}
        </button>
      )}
      {moreError && (
        <p className="load-error" role="alert">
          다음 기록을 불러오지 못했어요. ({moreError})
        </p>
      )}
    </>
  );
}
