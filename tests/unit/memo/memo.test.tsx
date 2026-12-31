// 수정 메모 (DESIGN §14.6, API_SPEC 0.7 §3.4 notes: 1–5 entries, 1–300 characters each): quotes, entries, the basket store.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { MemoLayer } from '../../../src/features/memo/MemoLayer';
import {
  cleanQuote,
  parseMemoEntry,
  loadMemos,
  MAX_ENTRY,
  MAX_MEMOS,
  MAX_QUOTE,
  memoEntries,
  memoEntry,
  memoLabel,
  noteLimit,
  saveMemos,
  touchesNoMemo,
  type Memo,
} from '../../../src/features/memo/memoLogic';

const m = (quote: string | null, note: string, id = 'a'): Memo => ({ id, quote, note });

describe('memo entries', () => {
  it('collapses whitespace and cuts long quotes', () => {
    expect(cleanQuote('  딸기는\n  거래가 늘어요 ')).toBe('딸기는 거래가 늘어요');
    const long = cleanQuote('가'.repeat(MAX_QUOTE + 10));
    expect(long).toBe(`${'가'.repeat(MAX_QUOTE)}…`);
  });

  it('turns curly quotes inside a quote into straight ones, so the entry still splits right', () => {
    const q = cleanQuote('참외는 “고당도” 상품으로 소개해요');
    expect(q).toBe('참외는 "고당도" 상품으로 소개해요');
    expect(parseMemoEntry(memoEntry(m(q, '더 짧게 해 줘')))).toEqual({ quote: q, note: '더 짧게 해 줘' });
  });

  it('joins a quote and its note into one entry, a whole-document memo is the note alone', () => {
    expect(memoEntry(m('딸기 거래가 늘어요', ' 근거 기간을 적어 줘 '))).toBe('“딸기 거래가 늘어요” 근거 기간을 적어 줘');
    expect(memoEntry(m(null, '더 짧게'))).toBe('더 짧게');
  });

  it('keeps every entry within 300 characters', () => {
    const q = cleanQuote('나'.repeat(500));
    expect(noteLimit(q)).toBe(MAX_ENTRY - q.length - 3);
    expect(memoEntry(m(q, '다'.repeat(500))).length).toBe(MAX_ENTRY);
    expect(memoEntry(m(null, '다'.repeat(500))).length).toBe(MAX_ENTRY);
  });

  it('skips empty notes and sends at most 5', () => {
    const ms = Array.from({ length: 7 }, (_, i) => m(null, i === 1 ? '  ' : `메모 ${i}`, `m${i}`));
    expect(memoEntries(ms)).toEqual(['메모 0', '메모 2', '메모 3', '메모 4', '메모 5']);
    expect(MAX_MEMOS).toBe(5);
  });

  it('labels a quote memo with the quote and a whole memo with the document kind', () => {
    expect(memoLabel(m('문장', 'x'), '초안')).toBe('“문장”');
    expect(memoLabel(m(null, 'x'), '리포트')).toBe('리포트 전체');
  });
});

describe('basket store', () => {
  const fake = () => {
    const data = new Map<string, string>();
    return {
      data,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
  };

  it('keeps one basket per draft or report and clears it when empty', () => {
    const s = fake();
    saveMemos('d1', [m(null, '더 짧게')], s);
    expect(loadMemos('d1', s)).toEqual([m(null, '더 짧게')]);
    expect(loadMemos('d2', s)).toEqual([]);
    saveMemos('d1', [], s);
    expect(s.data.size).toBe(0);
  });

  it('ignores broken stored values', () => {
    const s = fake();
    s.setItem('fa-memos:d1', '{oops');
    expect(loadMemos('d1', s)).toEqual([]);
  });
});

describe('MemoLayer', () => {
  it('shows the bottom pill instead of the basket button', () => {
    const html = renderToStaticMarkup(
      <MemoLayer scope={{ current: null }} researchId="none" kind="초안" onSend={() => {}} busy={false} error={null} />,
    );
    expect(html).toContain('placeholder="이 초안에서 고칠 점을 적어 주세요"');
    expect(html).not.toContain('memo-dock__pop');
    expect(html).not.toContain('memo-fab');
  });
});

describe('반영한 수정 메모', () => {
  it('reads a sent entry back into its quote and note', async () => {
    const { parseMemoEntry } = await import('../../../src/features/memo/memoLogic');
    expect(parseMemoEntry(memoEntry(m('딸기 거래', '기간을 적어 줘')))).toEqual({ quote: '딸기 거래', note: '기간을 적어 줘' });
    expect(parseMemoEntry('더 짧게')).toEqual({ quote: null, note: '더 짧게' });
  });

  it('shows the memos in the cream box: quote chip or the whole-document chip, then the note', async () => {
    const { ReportIntro } = await import('../../../src/features/report/ReportDoc');
    const html = renderToStaticMarkup(
      <ReportIntro question="q" understood="u" period={null} notes={['“딸기 거래” 기간을 적어 줘', '더 짧게']} kind="초안" />,
    );
    expect(html).toContain('반영한 수정 메모');
    expect(html).toContain('<span class="mq">“딸기 거래”</span> → 기간을 적어 줘');
    expect(html).toContain('<span class="mq mq-all">초안 전체</span> → 더 짧게');
    expect(renderToStaticMarkup(<ReportIntro question="q" understood="u" period={null} />)).not.toContain('반영한 수정 메모');
  });
});

describe('메모로 담지 않는 구역', () => {
  const zone = {} as Node;
  const other = {} as Node;
  const range = (hits: Node[]) => ({ intersectsNode: (n: Node) => hits.includes(n) });

  it('blocks a selection that touches a [data-no-memo] zone (11번가 글), even partly', () => {
    expect(touchesNoMemo(range([zone]), [zone])).toBe(true);
    expect(touchesNoMemo(range([other, zone]), [other, zone])).toBe(true);
  });

  it('keeps other selections, and pages with no such zone', () => {
    expect(touchesNoMemo(range([other]), [zone])).toBe(false);
    expect(touchesNoMemo(range([other]), [])).toBe(false);
  });
});
