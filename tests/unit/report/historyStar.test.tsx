import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { HistoryTable, canStar } from '../../../src/pages/HistoryPage';
import type { Conversation, ConvEntry } from '../../../src/layouts/conversations';

// 12/31 혜인: 기록 › 리포트 전체 표의 각 대화 줄, 최근 완성 리포트 옆에 별.
const entry = (over: Partial<ConvEntry> = {}): ConvEntry => ({
  id: 'r1', name: '리포트 1', draft: false, busy: false, merged: [], done: true, question: '봄 과일', createdAt: '2026-12-31T01:00:00Z', state: 'completed', revisedFrom: null, ...over,
} as ConvEntry);
const conv = (e: ConvEntry): Conversation => ({ id: 'c1', title: '봄 과일', updated: '2026-12-31T01:00:00Z', started: '2026-12-31T01:00:00Z', entries: [e] } as Conversation);

describe('history table star', () => {
  it('stars only a finished report', () => {
    expect(canStar(entry())).toBe(true);
    expect(canStar(entry({ draft: true }))).toBe(false);
    expect(canStar(entry({ busy: true }))).toBe(false);
    expect(canStar(entry({ done: false }))).toBe(false);
    expect(canStar(entry({ name: '답변 1' }))).toBe(false);
  });
  it('shows the star next to the newest report, filled when it is a favorite', () => {
    const on = renderToStaticMarkup(<HistoryTable convs={[conv(entry())]} isFav={() => true} onFav={() => true} />);
    expect(on).toContain('data-testid="fav-gem"');
    expect(on).toContain('aria-pressed="true"');
    expect(renderToStaticMarkup(<HistoryTable convs={[conv(entry())]} />)).not.toContain('fav-gem');
    expect(renderToStaticMarkup(<HistoryTable convs={[conv(entry({ draft: true }))]} isFav={() => false} onFav={() => true} />)).not.toContain('fav-gem');
  });
});
