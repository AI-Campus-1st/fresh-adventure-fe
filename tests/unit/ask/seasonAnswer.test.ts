// 계절·달 질문은 리포트 대신 서버 출하 시기로 짧게 답해요(12/31 혜인). 추천하지 않아요(PTS §11.2).
import { describe, expect, it } from 'vitest';
import { askedMonths, plan, seasonAnswer, type Ctx } from '../../../src/features/ask/askPlan';

const ctx: Ctx = { view: 'home', cur: [], name: (id) => id };
const S = (a: number | null, b: number | null, t: 'seasonal' | 'year_round' | null = 'seasonal') => ({ season_type: t, season_start_month: a, season_end_month: b });
const ITEMS = [
  { item_id: 'F01', item_name_ko: '딸기', item_group: 'Fruit', shipping_season: S(12, 5) },
  { item_id: 'F02', item_name_ko: '수박', item_group: 'Fruit', shipping_season: S(5, 7) },
  { item_id: 'F07', item_name_ko: '복숭아', item_group: 'Fruit', shipping_season: S(7, 9) },
  { item_id: 'V01', item_name_ko: '배추', item_group: 'Vegetable', shipping_season: S(null, null, 'year_round') },
  { item_id: 'V08', item_name_ko: '고추', item_group: 'Vegetable', shipping_season: null },
];

describe('계절·달 질문', () => {
  it('answers a season question without an item name, instead of a report', () => {
    expect(plan('여름에 소싱할 상품 알려줘', ctx).kind).toBe('season');
    expect(plan('7월에 들일 과일 뭐 있어?', ctx).kind).toBe('season');
  });
  it('keeps a report when the MD asks for one, and an item screen when an item is named', () => {
    expect(plan('여름 과일 정리해줘', ctx).kind).toBe('report');
    expect(plan('수박 여름에 얼마야?', ctx).kind).not.toBe('season');
  });
  it('reads seasons, n월 and 과일/채소', () => {
    expect(askedMonths('겨울에 뭐 팔아')).toEqual({ months: [12, 1, 2], label: '겨울(12~2월)', group: null });
    expect(askedMonths('3월 채소')).toEqual({ months: [3], label: '3월', group: 'Vegetable' });
    expect(askedMonths('다음 달에 뭐 팔까')).toBeNull();
  });
  it('lists items whose shipping season covers the months, across the year end, and says it is not advice', () => {
    const a = seasonAnswer(ITEMS, [6, 7, 8], '여름(6~8월)');
    expect(a.ids).toEqual(['F02', 'F07']);
    expect(a.text).toContain('수박(출하 5~7월) · 복숭아(출하 7~9월)');
    expect(a.text).toContain('소싱 추천이 아니에요');
    expect(a.text).toContain('연중 출하되는 품목은 배추예요.');
    expect(a.text).toContain('고추는 출하 시기 정보가 없어요.');
    expect(seasonAnswer(ITEMS, [1], '1월').ids).toEqual(['F01']);
  });
  it("reads '지금 출하 중인' as the month of this briefing week, only when the week is known (12/31 브리핑 칩)", () => {
    const p = plan('지금 출하 중인 과일 보여 줘', { ...ctx, now: '2026-12-21' });
    expect(p).toMatchObject({ kind: 'season', months: [12], group: 'Fruit', label: '이번 브리핑 기준 주(12/21)가 속한 12월' });
    expect(plan('지금 출하 중인 과일 보여 줘', ctx).kind).toBe('report');
    expect(askedMonths('지금 딸기 어때', '2026-12-21')).toBeNull();
  });
  it('keeps only fruit or vegetables when asked', () => {
    expect(seasonAnswer(ITEMS, [6, 7, 8], '여름(6~8월)', 'Vegetable').ids).toEqual([]);
    expect(seasonAnswer(ITEMS, [6, 7, 8], '여름(6~8월)', 'Fruit').text).toContain('출하되는 과일은');
  });

  // 민지 리뷰 12/31 10:00
  it('1. names year-round and no-data vegetables instead of saying there are none', () => {
    const t = seasonAnswer(ITEMS, [6, 7, 8], '여름(6~8월)', 'Vegetable').text;
    expect(t).toContain('여름(6~8월)에 출하 시기가 따로 걸리는 채소는 없어요.');
    expect(t).toContain('연중 출하되는 채소는 배추예요.');
    expect(t).toContain('고추는 출하 시기 정보가 없어요.');
    expect(t).not.toContain('채소이 없어요');
    const withApple = [...ITEMS, { item_id: 'F04', item_name_ko: '사과', item_group: 'Fruit', shipping_season: S(null, null, 'year_round') }];
    expect(seasonAnswer(withApple, [7], '7월', 'Fruit').text).toContain('연중 출하되는 과일은 사과예요.');
  });
  it('2. sends price, interest and volume questions about a month to a report', () => {
    expect(plan('7월 가격이 많이 오른 품목은?', ctx).kind).toBe('report');
    expect(plan('5월부터 관심이 오르는 채소는?', ctx).kind).toBe('report');
    expect(plan('2026년 11월 거래량이 늘어난 품목', ctx).kind).toBe('report');
    expect(plan('지금 출하 중인 채소', { ...ctx, now: '2026-12-21' }).kind).toBe('season');
  });
  it('3. reads a month range', () => {
    expect(askedMonths('6월~8월에 나오는 과일')).toEqual({ months: [6, 7, 8], label: '6~8월', group: 'Fruit' });
    expect(askedMonths('6~8월 과일')).toMatchObject({ months: [6, 7, 8] });
    expect(askedMonths('11월부터 2월까지 채소')).toMatchObject({ months: [11, 12, 1, 2], label: '11~2월' });
    expect(plan('6월~8월에 나오는 과일', ctx)).toMatchObject({ kind: 'season', months: [6, 7, 8] });
  });
});
