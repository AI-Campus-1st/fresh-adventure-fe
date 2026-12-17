// React state for AI research runs. A new request cancels the running one; `reset` and leaving the screen too.
// `useResearch` holds one run (상품 인텔리전스 AI 해석). `useResearchThread` holds one AI 소싱 conversation: a question,
// then memo revisions, each a new answer in the same thread (DESIGN §14.6; main #157 — 12/18 shows
// question → 탐험 중 → answer → memo revision; the draft/outline step comes with AI02 on 12/23).
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ResearchRequest } from '../../services/api/researchTypes';
import { runResearch, type ResearchRun } from './runResearch';

export function useResearch() {
  const [run, setRun] = useState<ResearchRun>({ phase: 'idle' });
  const ctrl = useRef<AbortController | null>(null);

  const start = useCallback((request: ResearchRequest, label: string) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    runResearch(request, label, setRun, c.signal).catch(() => {
      // Aborted by a newer request or by leaving the screen: nothing to show.
    });
  }, []);

  const reset = useCallback(() => {
    ctrl.current?.abort();
    setRun({ phase: 'idle' });
  }, []);

  useEffect(() => () => ctrl.current?.abort(), []);

  return { run, start, reset, busy: run.phase === 'exploring' };
}

/** One answer in the thread: the first comes from the question, the next ones from memos on the answer before. */
export interface Turn {
  key: number;
  question: string;
  /** Memos this answer was asked to reflect; empty for the first answer. */
  notes: string[];
  run: ResearchRun;
}

export const MAX_NOTES = 5;
export const MAX_NOTE_LENGTH = 300;

export function useResearchThread() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const turnsRef = useRef<Turn[]>([]);
  const ctrl = useRef<AbortController | null>(null);
  const seq = useRef(0);

  const update = useCallback((f: (ts: Turn[]) => Turn[]) => {
    turnsRef.current = f(turnsRef.current);
    setTurns(turnsRef.current);
  }, []);

  const launch = useCallback(
    (request: ResearchRequest, question: string, notes: string[], keep: Turn[]) => {
      ctrl.current?.abort();
      const c = new AbortController();
      ctrl.current = c;
      const key = ++seq.current;
      update(() => [...keep, { key, question, notes, run: { phase: 'exploring', label: question, state: null, trace: [] } }]);
      runResearch(request, question, (run) => update((ts) => ts.map((t) => (t.key === key ? { ...t, run } : t))), c.signal).catch(
        () => {
          // Aborted by a newer request or by leaving the screen: nothing to show.
        },
      );
    },
    [update],
  );

  /** A new question starts a new thread. */
  const ask = useCallback(
    (question: string) => {
      const q = question.trim();
      if (q) launch({ mode: 'question', question: q }, q, [], []);
    },
    [launch],
  );

  /** Ask again with memos on the latest answer; the backend rereads that run's result and evidence. */
  const revise = useCallback(
    (notes: string[]) => {
      const clean = notes.map((n) => n.trim()).filter(Boolean).slice(0, MAX_NOTES);
      // The latest answer that has a result (a failed revision in between does not count).
      const last = [...turnsRef.current].reverse().find((t) => t.run.phase === 'done' && !!t.run.data.result);
      if (!clean.length || !last || last.run.phase !== 'done') return;
      launch(
        { mode: 'question', question: last.question, parent_research_id: last.run.data.research_id, notes: clean },
        last.question,
        clean,
        turnsRef.current,
      );
    },
    [launch],
  );

  useEffect(() => () => ctrl.current?.abort(), []);

  const busy = turns.at(-1)?.run.phase === 'exploring';
  return { turns, ask, revise, busy };
}
