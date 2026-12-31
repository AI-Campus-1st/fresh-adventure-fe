import { beforeEach, describe, expect, it, vi } from 'vitest';
import { autoReportable, reportFor } from '../../../src/features/research/autoReport';

// 12/31 혜인: 초안 단계 없애기 — 답을 찾은 초안은 fe가 바로 리포트를 만들어요(한 초안에 한 번만).
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
});
const list = (items: object[]) => async () => ({ data: { items, next_cursor: null } });

describe('autoReportable', () => {
  const d = (over: object) => ({ mode: 'draft', state: 'completed', result: { outcome: 'answered', outline: { sections: [] } }, ...over }) as never;
  it('only for a finished, answered draft', () => {
    expect(autoReportable(d({}))).toBe(true);
    expect(autoReportable(d({ state: 'running' }))).toBe(false);
    expect(autoReportable(d({ mode: 'report' }))).toBe(false);
    expect(autoReportable(d({ result: { outcome: 'insufficient_evidence', outline: { sections: [] } } }))).toBe(false);
  });
});

describe('reportFor', () => {
  it('starts one report for the draft and remembers it', async () => {
    const post = vi.fn(async () => ({ data: { research_id: 'rep1', state: 'queued' } }));
    const [a, b] = await Promise.all([reportFor('d1', list([]), post), reportFor('d1', list([]), post)]);
    expect([a, b]).toEqual(['rep1', 'rep1']);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('/research', { mode: 'report', parent_research_id: 'd1' });
    expect(await reportFor('d1', list([]), post)).toBe('rep1');
    expect(post).toHaveBeenCalledTimes(1);
  });
  it('uses a report already made from the draft', async () => {
    const post = vi.fn();
    const got = await reportFor('d2', list([{ research_id: 'old', mode: 'report', parent_research_id: 'd2' }]), post);
    expect(got).toBe('old');
    expect(post).not.toHaveBeenCalled();
  });
  it('lets a failed start be tried again', async () => {
    const bad = vi.fn(async () => {
      throw new Error('down');
    });
    await expect(reportFor('d3', list([]), bad)).rejects.toThrow('down');
    const ok = vi.fn(async () => ({ data: { research_id: 'rep3', state: 'queued' } }));
    expect(await reportFor('d3', list([]), ok)).toBe('rep3');
  });
});
