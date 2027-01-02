// 1/2 혜인: 품목 없는 화면에서 '리포트 만들어줘'면 바로 전에 본 품목으로 쓸지 물어요. 빈 브리핑 카드는 다른 카드로 이어 줘요.
import { describe, expect, it } from 'vitest';
import { plan, type Ctx } from '../../../src/features/ask/askPlan';
import { critAnswer } from '../../../src/pages/AiSourcingPage';
import type { BriefingData } from '../../../src/services/api/briefingTypes';

const name = (id: string) => ({ F03: '참외', F02: '수박' })[id] ?? id;

describe('바로 전에 본 품목으로 리포트', () => {
  it('asks instead of letting AI pick items', () => {
    const p = plan('리포트 만들어줘', { view: 'other', cur: [], name, last: ['F03', 'F02'] });
    expect(p).toMatchObject({ kind: 'reuse', ids: ['F03', 'F02'] });
  });
  it('keeps the old behavior with items on screen, a named item, or nothing seen before', () => {
    expect(plan('리포트 만들어줘', { view: 'compare', cur: ['F03', 'F02'], name, last: ['F01'] })).toMatchObject({ kind: 'report', ids: ['F03', 'F02'] });
    expect(plan('참외 리포트 만들어줘', { view: 'other', cur: [], name, last: ['F02'] }).kind).not.toBe('reuse');
    expect(plan('리포트 만들어줘', { view: 'other', cur: [], name } as Ctx)).toMatchObject({ kind: 'report', ids: [] });
  });
  it('tells what to do when a value change has no item', () => {
    const p = plan('판매가 15000원으로 바꿔줘', { view: 'other', cur: [], name });
    expect(p.kind).toBe('msg');
    if (p.kind === 'msg') expect(p.msg).toContain('먼저 골라 주세요');
  });
});

describe('빈 브리핑 카드', () => {
  const b = {
    interest_surge: { items: [] },
    upcoming_season: { items: [{ item_name_ko: '미나리' }, { item_name_ko: '참외' }] },
    growth_with_interest: { items: [{ item_name_ko: '양파' }] },
  } as unknown as BriefingData;
  it('points to the other cards that have items this week', () => {
    const t = critAnswer('interest_surge', b, true);
    expect(t).toContain("카드는 비어 있어요");
    expect(t).toContain("'곧 찾는 시기'에는 미나리·참외");
    expect(t).toContain("'거래 성장·관심 우위'에는 양파");
  });
  it('does not add other cards when the asked card has items', () => {
    expect(critAnswer('upcoming_season', b, true)).not.toContain('대신');
  });
});
