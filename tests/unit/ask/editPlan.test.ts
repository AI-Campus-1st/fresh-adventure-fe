import { describe, expect, it } from 'vitest';
import { applyOp, koNumber, parseEdit, rejectReason } from '../../../src/features/ask/editPlan';

// 1/1 혜인: 사이드 패널에서 말로 도입 검토 값 바꾸기 (상대값 포함, [적용] 전 제안만).
describe('koNumber', () => {
  it.each([
    ['45,000원', 45000],
    ['4만 5천원', 45000],
    ['4.5만', 45000],
    ['3천', 3000],
    ['800kg', 800],
    ['4만5000', 45000],
  ])('%s → %d', (s, n) => expect(koNumber(s)).toBe(n));
});

describe('parseEdit', () => {
  it('reads set values', () => {
    expect(parseEdit('판매가 45,000원으로 바꿔 줘')).toEqual({ field: 'selling_price', op: { kind: 'set', n: 45000 } });
    expect(parseEdit('목표 마진 25%로')).toEqual({ field: 'target', op: { kind: 'set', n: 25 } });
    expect(parseEdit('물량 800kg')).toEqual({ field: 'quantity', op: { kind: 'set', n: 800 } });
    expect(parseEdit('수수료 12%')).toEqual({ field: 'commission_pct', op: { kind: 'set', n: 12 } });
    expect(parseEdit('판매가 -500원')).toEqual({ field: 'selling_price', op: { kind: 'set', n: -500 } });
  });
  it('reads relative values', () => {
    expect(parseEdit('판매가 3,000원 올려 줘')).toEqual({ field: 'selling_price', op: { kind: 'add', n: 3000 } });
    expect(parseEdit('판매가 10% 내려 줘')).toEqual({ field: 'selling_price', op: { kind: 'rate', n: -10 } });
    expect(parseEdit('목표 마진 5% 올려')).toEqual({ field: 'target', op: { kind: 'add', n: 5 } });
    expect(parseEdit('물량 두 배로')).toEqual({ field: 'quantity', op: { kind: 'mul', n: 2 } });
    expect(parseEdit('배송비 500원 줄여')).toEqual({ field: 'shipping_cost', op: { kind: 'add', n: -500 } });
  });
  it('reads a request for a suggestion', () => {
    expect(parseEdit('판매가 추천해 줘')).toEqual({ field: 'selling_price', recommend: true });
  });
  it('leaves other questions alone', () => {
    expect(parseEdit('딸기 가격은 어때?')).toBeNull();
    expect(parseEdit('판매가는 어떻게 정해?')).toBeNull();
    expect(parseEdit('양파 공급사 어디 있어?')).toBeNull();
  });
});

describe('applyOp and rejectReason', () => {
  it('applies relative changes to the current value', () => {
    expect(applyOp('selling_price', 42900, { kind: 'add', n: 3000 })).toBe(45900);
    expect(applyOp('selling_price', 42900, { kind: 'rate', n: -10 })).toBe(38610);
    expect(applyOp('quantity', 500, { kind: 'mul', n: 2 })).toBe(1000);
    expect(applyOp('target', 20, { kind: 'add', n: 5 })).toBe(25);
    expect(applyOp('selling_price', null, { kind: 'add', n: 3000 })).toBeNull();
  });
  it('blocks values that cannot be', () => {
    expect(rejectReason('selling_price', -500)).toBe('판매가는 0보다 커야 해요.');
    expect(rejectReason('target', 150)).toBe('목표 마진은 0%보다 크고 100%보다 작아야 해요.');
    expect(rejectReason('fixed_cost', 0)).toBeNull();
    expect(rejectReason('selling_price', 45000)).toBeNull();
  });
});
