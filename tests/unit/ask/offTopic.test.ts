import { describe, expect, it } from 'vitest';
import { plan, type Ctx } from '../../../src/features/ask/askPlan';

// 12/31 사이드 패널: 소싱과 상관없어 보이는 질문은 리포트(1~2분) 대신 되물어요.
const name = (id: string) => ({ F01: '딸기', V01: '양파' })[id] ?? id;
const home: Ctx = { view: 'home', cur: [], name };
const intel: Ctx = { view: 'intel', cur: ['F01'], name };
const other: Ctx = { view: 'other', cur: [], name };

describe('off-topic questions ask back', () => {
  it.each(['오늘 점심 뭐 먹지?', '회의록 정리해 줘', '오늘 날씨 어때?', '안녕'])('asks back for "%s"', (q) => {
    expect(plan(q, home).kind).toBe('clarify');
    expect(plan(q, other).kind).toBe('clarify');
  });
  it('keeps sourcing questions going to a report or a screen', () => {
    expect(plan('다음 달에 팔 과일 추천해 줘', home).kind).toBe('report');
    expect(plan('요즘 수입 과일 시장 정리해 줘', home).kind).toBe('report');
    expect(plan('양파 가격은 어때?', home).kind).not.toBe('clarify');
    expect(plan('관심 급상승은 어떤 기준으로 골라?', home).kind).toBe('criteria');
    expect(plan('7월에 출하되는 거', home).kind).toBe('season');
  });
  it('keeps short follow-ups about the item on screen', () => {
    expect(plan('시기는 어때?', intel).kind).not.toBe('clarify');
    expect(plan('자세히 보여 줘', intel).kind).not.toBe('clarify');
    expect(plan('마진 얼마나 남아?', intel).kind).not.toBe('clarify');
  });
});
