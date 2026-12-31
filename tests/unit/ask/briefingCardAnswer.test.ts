// 브리핑 카드가 답하는 질문(12/31 혜인): '요즘 뜨는 품목'은 리포트 대신 그 카드를 펼치고 카드 품목을 짧게 설명해요.
import { describe, expect, it } from 'vitest';
import { plan, type Ctx } from '../../../src/features/ask/askPlan';
import { critAnswer } from '../../../src/pages/AiSourcingPage';
import type { BriefingData } from '../../../src/services/api/briefingTypes';

const ctx: Ctx = { view: 'home', cur: [], name: (id) => id };
const b = (surge: string[], growth: string[]) =>
  ({
    interest_surge: { items: surge.map((n) => ({ item_name_ko: n })) },
    upcoming_season: { items: [] },
    growth_with_interest: { items: growth.map((n) => ({ item_name_ko: n })) },
  }) as unknown as BriefingData;

describe('브리핑 카드로 답하는 질문', () => {
  it.each([
    ['요즘 뜨는 품목', 'interest_surge'],
    ['관심 늘어난 품목 알려줘', 'interest_surge'],
    ['요즘 인기 있는 과일', 'interest_surge'],
    ['거래량 늘어난 채소', 'growth_with_interest'],
    ['거래가 성장한 품목은?', 'growth_with_interest'],
  ])('%s → %s 카드', (q, sig) => expect(plan(q, ctx)).toMatchObject({ kind: 'criteria', sig, list: true }));

  it('keeps reports for price questions, month questions, asking for a report, and criteria questions as before', () => {
    expect(plan('가격 오른 품목', ctx).kind).toBe('report');
    expect(plan('5월부터 관심이 오르는 채소는?', ctx).kind).toBe('report');
    expect(plan('요즘 뜨는 품목 정리해줘', ctx).kind).toBe('report');
    expect(plan('관심 급상승 기준이 뭐야?', ctx)).toMatchObject({ kind: 'criteria', sig: 'interest_surge' });
    expect(plan('관심 급상승 기준이 뭐야?', ctx)).not.toHaveProperty('list');
  });

  it('says the card items first, then the rule in one line', () => {
    expect(critAnswer('interest_surge', b(['딸기', '감귤'], []), true)).toMatch(/^이번 주 '관심 급상승' 카드에 든 품목은 딸기·감귤이에요\. .*관심은 판매량이 아니에요\.$/);
    expect(critAnswer('growth_with_interest', b([], ['무']), true)).toContain("'거래 성장·관심 우위' 카드에 든 품목은 무예요.");
    expect(critAnswer('interest_surge', b([], []), true)).toContain("'관심 급상승' 카드는 비어 있어요.");
  });
});
