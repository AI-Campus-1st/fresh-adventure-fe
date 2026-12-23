// 사이드바 기록 (DESIGN §13.1, prototype-v2): records grouped per sourcing question by parent_research_id,
// the 5 latest conversations, `[초안] 리포트 n`·`리포트 n` inside.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { groupConversations, memoGist, rowTag } from '../../../src/layouts/conversations';
import { SIDE_CONVS, SIDE_EMPTY, SideHistoryList, shortDate } from '../../../src/layouts/SideHistory';
import type { ReportSummary } from '../../../src/services/api/researchTypes';

const row = (id: string, mode: ReportSummary['mode'], at: string, parent: string | null = null, question: string | null = 'q'): ReportSummary => ({
  research_id: id,
  mode,
  question,
  item_ids: [],
  parent_research_id: parent,
  state: 'completed',
  outcome: 'answered',
  validated: true,
  created_at: `2026-12-23T0${at}:00Z`,
  updated_at: `2026-12-23T0${at}:30Z`,
});

// Question A: draft d1 → report r1 → memo revision r2; draft memo revision d2 from d1. Question B: draft d3, still running.
const rows = [
  row('d1', 'draft', '1:00', null, '봄 과일'),
  row('r1', 'report', '1:10', 'd1', '봄 과일'),
  row('d3', 'draft', '1:15', null, '김장 채소'),
  row('r2', 'report', '1:20', 'r1', '봄 과일'),
  row('d2', 'draft', '1:30', 'd1', '봄 과일'),
];
rows[2] = { ...rows[2]!, state: 'running', outcome: null };

describe('groupConversations', () => {
  it('puts every record that follows from one question in one conversation, latest change first', () => {
    const convs = groupConversations(rows);
    expect(convs.map((c) => c.title)).toEqual(['봄 과일', '김장 채소']);
    expect(convs[0]!.id).toBe('d1');
  });

  it('shows a draft that became a report as that report (same n); a memo revision takes the next n', () => {
    const [a, b] = groupConversations(rows);
    expect(a!.entries.map((e) => [e.id, e.draft ? `[초안] ${e.name}` : e.name, e.merged])).toEqual([
      ['d2', '[초안] 리포트 3', []],
      ['r2', '리포트 2', []],
      ['r1', '리포트 1', ['d1']],
    ]);
    expect(b!.entries).toMatchObject([{ id: 'd3', name: '리포트 1', draft: true, busy: true, merged: [], done: false, revisedFrom: null }]);
    // `↳ 리포트 k에서 수정`: r2 from r1's row, d2 from d1 (shown as 리포트 1).
    expect(a!.entries.map((e) => [e.name, e.revisedFrom])).toEqual([['리포트 3', '리포트 1'], ['리포트 2', '리포트 1'], ['리포트 1', null]]);
    expect(a!.started).toBe('2026-12-23T01:00:00Z');
  });

  it('starts a new conversation when the parent is not in the list, and names AI01 answers 답변 n', () => {
    const convs = groupConversations([row('q2', 'question', '2:00', 'gone', '옛 질문')]);
    expect(convs).toHaveLength(1);
    expect(convs[0]!.entries[0]!.name).toBe('답변 1');
  });
});

describe('SideHistoryList', () => {
  const render = (activeId: string | null, open: Record<string, boolean> = {}) =>
    renderToStaticMarkup(<SideHistoryList convs={groupConversations(rows)} activeId={activeId} open={open} onToggle={() => {}} />);

  it('shows nothing while loading, the empty line with no records, and at most 5 conversations', () => {
    expect(renderToStaticMarkup(<SideHistoryList convs={null} activeId={null} open={{}} onToggle={() => {}} />)).toBe('');
    expect(renderToStaticMarkup(<SideHistoryList convs={[]} activeId={null} open={{}} onToggle={() => {}} />)).toContain(SIDE_EMPTY);
    expect(SIDE_CONVS).toBe(5);
  });

  it('folds conversations, unfolding the one that holds the open record and marking it', () => {
    const html = render('d1');
    expect(html).toContain('aria-label="봄 과일 리포트 접기"');
    expect(html).toContain('aria-label="김장 채소 리포트 펼치기"');
    // On the draft page the row of the report made from it is marked.
    expect(html).toMatch(/class="rep active"><a href="#\/report\/r1" aria-current="page" title="리포트 1"><span>리포트 1<\/span>/);
    expect(html).toContain('<span>[초안] 리포트 3</span>');
    expect(html).not.toContain('#/report/d1"');
    expect(html).not.toContain('#/report/d3"><span');
  });

  it('follows the folded state the user chose, links the title to the 대화 screen, and spins while one is made', () => {
    const html = render(null, { d3: true });
    expect(html).toContain('href="#/chat/d1" title="봄 과일"');
    expect(html).toContain('<span class="spin" aria-label="만드는 중"></span><span>[초안] 리포트 1</span>');
    expect(html).not.toContain('#/report/r1');
  });

  it('writes the date as month/day', () => {
    expect(shortDate('2026-12-23T05:00:00Z')).toMatch(/^12\/2[34]$/);
    expect(shortDate('oops')).toBe('');
  });
});

describe('부제 (rule-made tag)', () => {
  const data = (notes: string[], names: string[] | null) => ({
    notes,
    result: names ? { candidates: names.map((item_name_ko) => ({ item_name_ko })) } : null,
  });

  it('takes the first memo without its quote and asking ending, with 외 n for more', () => {
    expect(memoGist('수박은 빼고 참외로 바꿔 줘')).toBe('수박은 빼고 참외로 바꿔');
    expect(memoGist('“딸기 거래가 늘어요” 근거 기간을 같이 적어 주세요.')).toBe('근거 기간을 같이 적어');
    expect(memoGist('전체적으로 짧게 정리해 줘')).toBe('전체적으로 짧게 정리');
    expect(memoGist('줘')).toBe('줘');
    expect(rowTag(data(['수박 빼고 참외로 바꿔 줘', '더 짧게'], ['딸기']))).toBe('수박 빼고 참외로 바꿔 외 1');
  });

  it('names the candidates otherwise', () => {
    expect(rowTag(data([], ['딸기', '참외']))).toBe('딸기·참외 후보');
    expect(rowTag(data([], ['딸기', '참외', '무', '사과']))).toBe('딸기·참외 외 2 후보');
    expect(rowTag(data([], []))).toBe('후보 없음');
    expect(rowTag(data([], null))).toBeNull();
    expect(rowTag(null)).toBeNull();
  });

  it('follows the name with ` · 꼬리표` when it has been read', () => {
    const html = renderToStaticMarkup(
      <SideHistoryList convs={groupConversations(rows)} activeId="r1" open={{}} onToggle={() => {}} subtitles={new Map([['r1', '딸기·참외 후보']])} />,
    );
    expect(html).toContain('<span>리포트 1 · 딸기·참외 후보</span>');
    expect(html).toContain('<span>리포트 2</span>');
  });
});
