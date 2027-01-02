import { describe, expect, it } from 'vitest';
import { monthAction, monthNote, startPrice, ymLabel, marketHint, setMarketHint } from '../../../src/features/review/marketMonth';
import type { MarketOverview } from '../../../src/services/api/simulationTypes';

// 1/1 혜인 (12/31 팀 대면 동의): 판매가 시세 시작값, 기준 달(be #53), 건드렸으면 안내만.
const ov = (retail: MarketOverview['retail'], extra: Partial<MarketOverview> = {}): MarketOverview => ({ wholesale_latest: null, wholesale_range: null, retail, ...extra });

describe('ymLabel', () => {
  it('shows the year', () => {
    expect(ymLabel('2026-08')).toBe('2026년 8월');
    expect(ymLabel(null)).toBe('최신 달');
  });
});

describe('startPrice', () => {
  it('uses the KAMIS 대형마트 price only in the screen unit', () => {
    expect(startPrice(ov({ price: 32466.8, ym: '2026-11', unit: 'kg', per_kg: null }), 'kg')).toBe(32467);
    expect(startPrice(ov({ price: 19263.1, ym: '2026-11', unit: '1개', per_kg: null }), 'count')).toBe(19263);
    expect(startPrice(ov({ price: 1558.9, ym: '2026-11', unit: '1개', per_kg: null }), 'kg')).toBeNull();
    expect(startPrice(ov(null), 'kg')).toBeNull();
    expect(startPrice(null, 'kg')).toBeNull();
  });
  it('개·포기 단위 품목은 도매가 × 소매 마크업 (1/1 혜인)', () => {
    const o = { ...ov({ price: 16892.8, ym: '2026-11', unit: '10개', per_kg: null }), wholesale_latest: { price: 5381.2, ym: '2026-11' } };
    expect(startPrice(o, 'kg', 1.37)).toBe(7372);
    expect(startPrice(o, 'kg')).toBeNull();
  });
});

describe('monthNote', () => {
  it('최신 달이 아닌 이유만 짧게', () => {
    expect(monthNote(ov(null, { ym: '2026-08', latest_ym: '2026-11' }), false)).toBe('2026년 11월 도매가가 없어 8월 값으로 대체했어요.');
    expect(monthNote(ov(null, { ym: '2025-12', latest_ym: '2026-11' }), false)).toBe('2026년 11월 도매가가 없어 2025년 12월 값으로 대체했어요.');
  });
  it('MD가 고른 달이면 견적 비교 기준만', () => {
    expect(monthNote(ov(null, { ym: '2026-03', latest_ym: '2026-11' }), true)).toBe('견적 비교는 2026년 11월 기준이에요.');
  });
  it('최신 달이면 없음', () => {
    expect(monthNote(ov(null, { ym: '2026-11', latest_ym: '2026-11' }), true)).toBeNull();
    expect(monthNote(ov(null), false)).toBeNull();
  });
});

describe('monthAction', () => {
  const start = { value: '32467', start: true };
  it('fills an empty price', () => {
    expect(monthAction({ price: 30000, selling: { value: '' }, touched: true, monthChanged: false })).toBe('fill');
  });
  it('follows the month while nothing was touched', () => {
    expect(monthAction({ price: 30000, selling: start, touched: false, monthChanged: true })).toBe('fill');
  });
  it('only asks once the MD touched any input', () => {
    expect(monthAction({ price: 30000, selling: start, touched: true, monthChanged: true })).toBe('notice');
    expect(monthAction({ price: 30000, selling: { value: '45000', start: false }, touched: false, monthChanged: true })).toBe('notice');
  });
  it('does nothing when the price is the same, missing, or the month did not change for an MD value', () => {
    expect(monthAction({ price: 32467, selling: start, touched: true, monthChanged: true })).toBe('none');
    expect(monthAction({ price: null, selling: { value: '' }, touched: false, monthChanged: true })).toBe('none');
    expect(monthAction({ price: 30000, selling: { value: '45000', start: false }, touched: true, monthChanged: false })).toBe('none');
  });
});

describe('marketHint (판매가 추천이 쓰는 품목별 시세)', () => {
  it('품목별로 따로 기억해요', () => {
    setMarketHint('F01', { price: 32467, wholesale: 27395, month: '2026년 11월' });
    expect(marketHint('F01')?.price).toBe(32467);
    expect(marketHint('F07')).toBeNull();
  });
});
