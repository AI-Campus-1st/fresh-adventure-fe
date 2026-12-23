// Conversations for the sidebar, 기록 and 대화 screens: GET /v1/reports (the most the API returns at once, 100) grouped
// by `parent_research_id` (conversations.ts). Read again when `reloadKey` changes (each screen change) and every 3 s while
// a record among them is being made. Row tags and memo counts come from each record (`GET /reports/{id}`), read only for
// the rows asked for.
import { useEffect, useMemo, useState } from 'react';
import { useApiMany } from '../hooks/useApi';
import { apiGet } from '../services/api/client';
import type { ReportListResponse, ResearchResponse } from '../services/api/researchTypes';
import { groupConversations, rowTag, type ConvEntry, type Conversation } from './conversations';

export const CONV_FETCH = 100;
export const CONV_POLL_MS = 3000;

export function useConversations(reloadKey: string): { convs: Conversation[] | null; error: string | null } {
  const [convs, setConvs] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () =>
      apiGet<ReportListResponse>(`/reports?limit=${CONV_FETCH}`, { signal: ctrl.signal })
        .then((res) => {
          const next = groupConversations(res.data.items);
          setConvs(next);
          setError(null);
          if (next.some((c) => c.entries.some((e) => e.busy))) timer = setTimeout(load, CONV_POLL_MS);
        })
        .catch((e: unknown) => {
          if (ctrl.signal.aborted) return;
          setError(e instanceof Error ? e.message : String(e));
          setConvs((c) => c ?? []);
        });
    load();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [reloadKey]);
  return { convs, error };
}

/** The record a row's tag and memos come from: the draft for a report made from it. */
const sourceOf = (e: ConvEntry) => e.merged[0] ?? e.id;
const pathOf = (id: string) => `/reports/${encodeURIComponent(id)}`;

/** Tag (부제) and memo count of each finished row in `entries`, by row id. */
export function useRowDetails(entries: readonly ConvEntry[]): ReadonlyMap<string, { tag: string | null; memos: number }> {
  const paths = useMemo(() => entries.filter((e) => e.done).map((e) => pathOf(sourceOf(e))), [entries]);
  const bodies = useApiMany<ResearchResponse>(paths);
  return useMemo(() => {
    const m = new Map<string, { tag: string | null; memos: number }>();
    for (const e of entries) {
      const r = bodies.get(pathOf(sourceOf(e)));
      if (r?.state === 'ok') m.set(e.id, { tag: rowTag(r.body.data), memos: (r.body.data.notes ?? []).length });
    }
    return m;
  }, [entries, bodies]);
}
