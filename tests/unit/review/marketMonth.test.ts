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
  it('최신 달에 도매가가 없으면 그 이유 (BUSINESS_ANALYTICS 0.22 §5.7)', () => {
    expect(monthNote(ov(null, { ym: '2026-08', latest_ym: '2026-11', months: ['2026-07', '2026-08'] }), false)).toBe('2026년 8월 기준 · 11월은 KAMIS 도매 조사 가격이 없어요.');
    expect(monthNote(ov(null, { ym: '2025-12', latest_ym: '2026-11' }), false)).toBe('2025년 12월 기준 · 11월은 KAMIS 도매 조사 가격이 없어요.');
  });
  it('최신 달에 가격이 있는데 옛 달을 고르면 가장 최근 달', () => {
    expect(monthNote(ov(null, { ym: '2026-03', latest_ym: '2026-11', months: ['2026-03', '2026-11'] }), true)).toBe('2026년 3월 기준이에요. 가장 최근 달은 2026년 11월이에요.');
    expect(monthNote(ov(null, { ym: '2026-03', latest_ym: '2026-11' }), true)).toBe('2026년 3월 기준이에요. 가장 최근 달은 2026년 11월이에요.');
  });
  it('최신 달에 가격이 없으면 골라도 그 이유', () => {
    expect(monthNote(ov(null, { ym: '2026-07', latest_ym: '2026-11', months: ['2026-07', '2026-08'] }), true)).toBe('2026년 7월 기준 · 11월은 KAMIS 도매 조사 가격이 없어요.');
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
