// 사이드바 `기록` (DESIGN §6 사이드바, §13.1; prototype-v2 `renderSidebar`): the 5 conversations changed most recently,
// grouped from GET /v1/reports (be #34) by `parent_research_id` (layouts/conversations.ts). Each row: ▸/▾, the question,
// the date; open, it lists `[초안] 리포트 n · 부제`·`리포트 n · 부제` newest first (a draft that became a report is that
// report), the open record in light green, a spinner while one is being made. 부제 is a rule-made tag (conversations.ts
// `rowTag`: the memo it reflects, or its candidates); the list API has neither, so only the records of unfolded
// conversations are read for it. The conversation holding the open record starts unfolded. The title opens the newest record (there is no
// conversation screen yet). Reloaded on every screen change, so a new question or memo revision shows up at once, and
// every 3 s while one of them is being made.
import { useEffect, useMemo, useState } from 'react';
import type { Route } from '../app/router';
import { toHash } from '../app/router';
import { useApiMany } from '../hooks/useApi';
import { apiGet } from '../services/api/client';
import type { ReportListResponse, ResearchResponse } from '../services/api/researchTypes';
import { convOpen, entryHolds, groupConversations, rowTag, type Conversation } from './conversations';

export const SIDE_CONVS = 5;
/** The most the list API returns at once (be #34: limit 1–100); conversations are grouped from these. */
export const SIDE_FETCH = 100;
/** How often the list is read again while a record in it is being made. */
export const SIDE_POLL_MS = 3000;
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
}

export function SideHistoryList({ convs, activeId, open, onToggle, subtitles }: ListProps) {
  if (convs === null) return null;
  if (convs.length === 0) return <p className="nav-empty">{SIDE_EMPTY}</p>;
  return (
    <ul className="conv-list" data-testid="side-history">
      {convs.slice(0, SIDE_CONVS).map((c) => {
        const isOpen = convOpen(c, open, activeId);
        return (
          <li key={c.id} className={isOpen ? 'conv open' : 'conv'}>
            <div className="conv-row">
              <button
                type="button"
                className="caret"
                aria-expanded={isOpen}
                aria-label={`${c.title} 리포트 ${isOpen ? '접기' : '펼치기'}`}
                onClick={() => onToggle(c.id, !isOpen)}
              >
                {isOpen ? '▾' : '▸'}
              </button>
              <a className="conv-link" href={toHash('report', c.entries[0]!.id)} title={c.title}>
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
  const [convs, setConvs] = useState<Conversation[] | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const activeId = route.name === 'report' ? route.itemId : null;

  useEffect(() => {
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () =>
      apiGet<ReportListResponse>(`/reports?limit=${SIDE_FETCH}`, { signal: ctrl.signal })
        .then((res) => {
          const next = groupConversations(res.data.items);
          setConvs(next);
          // While a record is being made, look again so its spinner stops when it is done.
          if (next.slice(0, SIDE_CONVS).some((c) => c.entries.some((e) => e.busy))) timer = setTimeout(load, SIDE_POLL_MS);
        })
        .catch(() => {
          // No list (backend down or older backend): keep what was shown, or the empty line.
          if (!ctrl.signal.aborted) setConvs((c) => c ?? []);
        });
    load();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [route.name, route.itemId]);

  // 부제: read the finished records of the unfolded conversations among the 5 shown.
  const paths = useMemo(
    () =>
      (convs ?? [])
        .slice(0, SIDE_CONVS)
        .filter((c) => convOpen(c, open, activeId))
        // A report made from a draft takes the draft's tag, so read the draft (finished by then) instead.
        .flatMap((c) => c.entries.filter((e) => e.done).map((e) => `/reports/${encodeURIComponent(e.merged[0] ?? e.id)}`)),
    [convs, open, activeId],
  );
  const bodies = useApiMany<ResearchResponse>(paths);
  const subtitles = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of convs ?? []) {
      for (const e of c.entries) {
        const r = bodies.get(`/reports/${encodeURIComponent(e.merged[0] ?? e.id)}`);
        const tag = r?.state === 'ok' ? rowTag(r.body.data) : null;
        if (tag) m.set(e.id, tag);
      }
    }
    return m;
  }, [convs, bodies]);

  return (
    <SideHistoryList
      convs={convs}
      activeId={activeId}
      open={open}
      onToggle={(id, o) => setOpen((m) => ({ ...m, [id]: o }))}
      subtitles={subtitles}
    />
  );
}
