// 기록 전체 보기 (conversation table) and 기록 › 대화 (report rows with the gem): DESIGN §6 `.rep-row`, §14.6.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { parseHash, toHash } from '../../../src/app/router';
import { groupConversations } from '../../../src/layouts/conversations';
import { ChatRows, rowState } from '../../../src/pages/ChatPage';
import { HistoryTable, filterConvs } from '../../../src/pages/HistoryPage';
import type { ReportSummary } from '../../../src/services/api/researchTypes';

const row = (id: string, mode: ReportSummary['mode'], at: string, parent: string | null, question: string, state: ReportSummary['state'] = 'completed'): ReportSummary => ({
  research_id: id,
  mode,
  question,
  item_ids: [],
  parent_research_id: parent,
  state,
  outcome: state === 'completed' ? 'answered' : null,
  validated: true,
  created_at: `2026-12-23T0${at}:00Z`,
  updated_at: `2026-12-23T0${at}:30Z`,
});
const convs = groupConversations([
  row('d1', 'draft', '1:00', null, '봄 과일'),
  row('r1', 'report', '1:10', 'd1', '봄 과일'),
  row('d2', 'draft', '1:20', 'r1', '봄 과일'),
  row('d3', 'draft', '1:30', null, '김장 채소', 'running'),
]);

describe('chat route', () => {
  it('parses #/chat/{id} and builds it', () => {
    expect(parseHash('#/chat/d1')).toEqual({ name: 'chat', itemId: 'd1' });
    expect(toHash('chat', 'd1')).toBe('#/chat/d1');
  });
});

describe('기록 전체 보기', () => {
  it('lists conversations with the newest report, counts and date, linking to the 대화 screen', () => {
    const html = renderToStaticMarkup(<HistoryTable convs={convs} />);
    expect(html).toContain('<a href="#/chat/d3">김장 채소</a>');
    expect(html).toContain('최근 [초안] 리포트 1 · 만드는 중');
    expect(html).toContain('<a href="#/chat/d1">봄 과일</a>');
    expect(html).toContain('최근 [초안] 리포트 2');
    expect(html).toContain('2개 (초안 1)');
  });

  it('searches the questions', () => {
    expect(filterConvs(convs, ' 김장 ').map((c) => c.id)).toEqual(['d3']);
    expect(filterConvs(convs, '')).toHaveLength(2);
  });
});

describe('기록 › 대화', () => {
  const spring = convs.find((c) => c.id === 'd1')!;

  it('gives each row its state chip', () => {
    expect(spring.entries.map((e) => rowState(e).t)).toEqual(['초안', '생성됨']);
    expect(rowState(convs.find((c) => c.id === 'd3')!.entries[0]!)).toEqual({ k: 'busy', t: '초안 만드는 중' });
  });

  it('draws report rows: name + tag, question, thread, memos, state, and the gem on finished reports only', () => {
    const details = new Map([
      ['d2', { tag: '참외 빼기', memos: 1 }],
      ['r1', { tag: '딸기·참외 후보', memos: 0 }],
    ]);
    const html = renderToStaticMarkup(<ChatRows conv={spring} details={details} isFav={(id) => id === 'r1'} onFav={() => true} />);
    expect(html).toContain('<b class="rep-name">[초안] 리포트 2</b><span class="rep-sub">참외 빼기</span>');
    expect(html).toContain('↳ 리포트 1에서 수정');
    expect(html).toContain('반영 메모 1');
    expect(html).toContain('<span class="rep-thread first">첫 질문</span>');
    expect(html).toContain('<b class="rep-name">리포트 1</b><span class="rep-sub">딸기·참외 후보</span>');
    expect(html.match(/data-testid="fav-gem"/g)).toHaveLength(1);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('class="rep-row st-draft"');
  });
});
