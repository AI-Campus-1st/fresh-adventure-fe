import { describe, expect, it } from 'vitest';
import { plan, type Ctx } from '../../../src/features/ask/askPlan';

// 12/31 사이드 패널: 보던 품목과 이어지지 않는 질문은 바로 옮기지 않고 되물어요.
const name = (id: string) => ({ F01: '딸기', V05: '양파' })[id] ?? id;
const intel: Ctx = { view: 'intel', cur: ['F01'], name };
const review: Ctx = { view: 'other', cur: ['F01'], name };
const home: Ctx = { view: 'home', cur: [], name };

describe('questions that leave the item on screen', () => {
  it('asks before moving to another item only', () => {
    const p = plan('양파 공급사 어디 있어?', intel);
    expect(p).toMatchObject({ kind: 'switch', from: ['F01'], to: ['V05'] });
    if (p.kind === 'switch') expect(p.next.kind).toBe('go');
    expect(plan('양파 마진 얼마나 남아?', review)).toMatchObject({ kind: 'switch', to: ['V05'] });
  });
  it('goes on for the same item, follow-ups and widening', () => {
    expect(plan('시기는 어때?', intel).kind).not.toBe('switch');
    expect(plan('딸기 마진 얼마나 남아?', intel).kind).toBe('quote');
    expect(plan('양파도 같이 봐 줘', intel)).toMatchObject({ kind: 'go', ids: ['F01', 'V05'] });
  });
  it('does not ask when nothing was on screen', () => {
    expect(plan('양파 가격은 어때?', home).kind).toBe('go');
  });
});
