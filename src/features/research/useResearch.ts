// React state for one AI sourcing research at a time. A new question cancels the previous run; leaving the screen too.
import { useCallback, useEffect, useRef, useState } from 'react';
import { runResearch, type ResearchRun } from './runResearch';

export function useResearch() {
  const [run, setRun] = useState<ResearchRun>({ phase: 'idle' });
  const ctrl = useRef<AbortController | null>(null);

  const ask = useCallback((question: string) => {
    const q = question.trim();
    if (!q) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    runResearch(q, setRun, c.signal).catch(() => {
      // Aborted by a newer question or by leaving the screen: nothing to show.
    });
  }, []);

  useEffect(() => () => ctrl.current?.abort(), []);

  return { run, ask, busy: run.phase === 'exploring' };
}
