// 사이드바 `기록` (DESIGN §6 사이드바, §13.1; prototype-v2 `renderSidebar`): the 5 conversations changed most recently,
// grouped from GET /v1/reports (be #34) by `parent_research_id` (layouts/conversations.ts). Each row: ▸/▾, the question,
// the date; open, it lists `[초안] 리포트 n · 부제`·`리포트 n · 부제` newest first (a draft that became a report is that
// report), the open record in light green, a spinner while one is being made. 부제 is a rule-made tag (conversations.ts
// `rowTag`: the memo it reflects, or its candidates); the list API has neither, so only the records of unfolded
// conversations are read for it. The conversation holding the open record starts unfolded; the title opens the 대화
// screen (#/chat/{id}). Reloaded on every screen change and every 3 s while a record is being made (useConversations).
import { useEffect, useMemo, useState } from 'react';
import type { Route } from '../app/router';
import { toHash } from '../app/router';
import { convOpen, entryHolds, type Conversation } from './conversations';
import { useConversations, useRowDetails } from './useConversations';
import { REVIEWS_CHANGED, byNewest, reviewGroups, type ReviewGroup } from '../features/review/reviewStore';

export const SIDE_CONVS = 5;
export const SIDE_EMPTY = 'AI 소싱에서 질문하면 여기에 기록돼요.';

/** `12/23`: month/day, in the viewer's time zone. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}/${d.getDate()}`;
}

interface ListProps {
  convs: Conversation[] | null;
  activeId: string | null;
  /** Folded state the user chose; otherwise a conversation is open when it holds the open record. */
  open: Record<string, boolean>;
  onToggle: (id: string, open: boolean) => void;
  /** 부제 by research_id, for the records already read. */
  subtitles?: ReadonlyMap<string, string>;
  /** The conversation open on the 대화 screen (`#/chat/{id}`): its row is marked. */
  activeConv?: string | null;
  /** 도입 검토 기록, one row per item, mixed with the conversations by latest change (DESIGN v0.7.16). */
  reviews?: ReviewGroup[];
  /** The review record open on screen (`#/reviews/{id}`). */
  activeReview?: string | null;
}

function ReviewRow({ g, isOpen, onToggle, activeReview }: { g: ReviewGroup; isOpen: boolean; onToggle: (o: boolean) => void; activeReview: string | null }) {
  const title = `${g.itemName} 도입 검토`;
  return (
    <li className={isOpen ? 'conv open' : 'conv'}>
      <div className="conv-row">
        <button type="button" className="caret" aria-expanded={isOpen} aria-label={`${title} 버전 ${isOpen ? '접기' : '펼치기'}`} onClick={() => onToggle(!isOpen)}>
          {isOpen ? '▾' : '▸'}
        </button>
        <a className="conv-link" href={toHash('reviews', g.versions[0]?.review_id)} title={title}>
          <span className="conv-title">
            <span className="rv-kind">도입 검토</span> {g.itemName}
          </span>
          <span className="conv-date">{shortDate(g.updated)}</span>
        </a>
      </div>
      {isOpen && (
        <ul className="rep-list">
          {g.versions.map((v) => {
            const on = v.review_id === activeReview;
            return (
              <li key={v.review_id} className={on ? 'rep active' : 'rep'}>
                <a href={toHash('reviews', v.review_id)} aria-current={on ? 'page' : undefined}>
                  <span>
                    v{v.version} · {v.status}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

export function SideHistoryList({ convs, activeId, open, onToggle, subtitles, activeConv = null, reviews = [], activeReview = null }: ListProps) {
  if (convs === null) return null;
  if (convs.length === 0 && reviews.length === 0) return <p className="nav-empty">{SIDE_EMPTY}</p>;
  const rows = [
    ...convs.map((c) => ({ kind: 'conv' as const, updated: c.updated, c })),
    ...reviews.map((g) => ({ kind: 'review' as const, updated: g.updated, g })),
  ]
    .sort(byNewest)
    .slice(0, SIDE_CONVS);
  return (
    <ul className="conv-list" data-testid="side-history">
      {rows.map((row) => {
        if (row.kind === 'review') {
          const key = `rv:${row.g.itemId}`;
          const isOpen = open[key] ?? row.g.versions.some((v) => v.review_id === activeReview);
          return <ReviewRow key={key} g={row.g} isOpen={isOpen} onToggle={(o) => onToggle(key, o)} activeReview={activeReview} />;
        }
        const c = row.c;
        const isOpen = convOpen(c, open, activeId);
        return (
          <li key={c.id} className={isOpen ? 'conv open' : 'conv'}>
            <div className={c.id === activeConv ? 'conv-row active' : 'conv-row'}>
              <button
                type="button"
                className="caret"
                aria-expanded={isOpen}
                aria-label={`${c.title} 리포트 ${isOpen ? '접기' : '펼치기'}`}
                onClick={() => onToggle(c.id, !isOpen)}
              >
                {isOpen ? '▾' : '▸'}
              </button>
              <a className="conv-link" href={toHash('chat', c.id)} title={c.title} aria-current={c.id === activeConv ? 'page' : undefined}>
                <span className="conv-title">{c.title}</span>
                <span className="conv-date">{shortDate(c.updated)}</span>
              </a>
            </div>
            {isOpen && (
              <ul className="rep-list">
                {c.entries.map((e) => {
                  const on = entryHolds(e, activeId);
                  const sub = subtitles?.get(e.id);
                  const label = `${e.draft ? '[초안] ' : ''}${e.name}${sub ? ` · ${sub}` : ''}`;
                  return (
                    <li key={e.id} className={on ? 'rep active' : 'rep'}>
                      <a href={toHash('report', e.id)} aria-current={on ? 'page' : undefined} title={label}>
                        {e.busy && <span className="spin" aria-label="만드는 중" />}
                        <span>{label}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function SideHistory({ route }: { route: Route }) {
  const { convs } = useConversations(`${route.name}/${route.itemId ?? ''}`);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [, setTick] = useState(0);
  useEffect(() => {
    const redraw = () => setTick((n) => n + 1);
    window.addEventListener(REVIEWS_CHANGED, redraw);
    return () => window.removeEventListener(REVIEWS_CHANGED, redraw);
  }, []);
  const activeId = route.name === 'report' ? route.itemId : null;
  // 부제: read the finished records of the unfolded conversations among the 5 shown.
  const shown = useMemo(
    () => (convs ?? []).slice(0, SIDE_CONVS).filter((c) => convOpen(c, open, activeId)).flatMap((c) => c.entries),
    [convs, open, activeId],
  );
  const details = useRowDetails(shown);
  const subtitles = useMemo(() => {
    const m = new Map<string, string>();
    for (const [id, d] of details) if (d.tag) m.set(id, d.tag);
    return m;
  }, [details]);

  return (
    <SideHistoryList
      convs={convs}
      activeId={activeId}
      activeConv={route.name === 'chat' ? route.itemId : null}
      reviews={reviewGroups()}
      activeReview={route.name === 'reviews' ? route.itemId : null}
      open={open}
      onToggle={(id, o) => setOpen((m) => ({ ...m, [id]: o }))}
      subtitles={subtitles}
    />
  );
}
