// 회신 글 → 견적 단가 (fe #94 리뷰, 선진 2번·민지 2번): '원/kg'(수박 '원/개') 값이 하나일 때만 채우고, 나머지는 비워 MD가 넣어요.
import { describe, expect, it } from 'vitest';

import { parseQuote, readPrice } from '../../../src/features/review/parseQuote';

describe('readPrice: 한 단위 값 하나일 때만', () => {
  it.each([
    ['12,000원/kg', 12000],
    ['12000원 / kg (부가세 별도)', 12000],
    ['12,000원/1kg', 12000],
    ['29,500원/kg (부가세 별도, 배송비 별도(상자당 3,000원))', 29500],
  ])('%s → %s', (v, n) => expect(readPrice(v)).toBe(n));

  it.each([
    '24,000원/2kg 상자',
    '32,000원/상자',
    '10,000~12,000원/kg',
    '10,000원~12,000원/kg',
    '10,000-12,000원/kg',
    '12.5천원/kg',
    '1만 2천원',
    '1만원/kg',
    '12,000원',
    '12,000',
    'kg당 12,000원 또는 상자당 22,000원',
    '12,000원/kg (대과 13,000원/kg)',
  ])('%s → 비워 둬요', (v) => expect(readPrice(v)).toBeNull());

  it('수박은 원/개만 읽어요', () => {
    expect(readPrice('18,000원/개', 'count')).toBe(18000);
    expect(readPrice('18,000원/kg', 'count')).toBeNull();
    expect(readPrice('18,000원/개')).toBeNull();
  });
});

describe('parseQuote 단가 칸', () => {
  it('fills the price from a 단가 line with one 원/kg value', () => {
    expect(parseQuote('- 단가: 12,000원/kg (부가세 별도, 배송비 포함)')).toMatchObject({ price: '12000', terms: '부가세 별도, 배송비 포함' });
  });

  it.each([
    '단가: 24,000원/2kg 상자',
    '단가: 10,000~12,000원/kg',
    '단가: 12.5천원/kg',
    '단가: 32,000원/상자',
    '단가: 1만 2천원',
  ])('leaves the price empty for "%s" and does not take another number from the text', (line) => {
    const got = parseQuote(`${line}\n- 배송비: 상자당 3,000원 별도`);
    expect(got.price).toBeUndefined();
    expect(got.terms).toBe('배송비 상자당 3,000원 별도');
  });

  it('reads the 시연 B 회신 단가 line (괄호 안 배송비 금액은 단가가 아니에요)', () => {
    expect(parseQuote('- 단가: 29,500원/kg (부가세 별도, 배송비 별도(상자당 3,000원))')).toMatchObject({ price: '29500', terms: '부가세 별도, 배송비 별도(상자당 3,000원)' });
  });

  it('without a 단가 line, takes the one 원/kg value in the text, but not when there are two', () => {
    expect(parseQuote('12,000원/kg에 드릴 수 있어요. 출고 1~2일, 2027-01-05부터').price).toBe('12000');
    expect(parseQuote('특품 13,000원/kg, 상품 11,000원/kg 가능해요').price).toBeUndefined();
  });

  it('reads 원/개 for a count item (수박)', () => {
    expect(parseQuote('단가: 18,000원/개', 'count').price).toBe('18000');
    expect(parseQuote('단가: 18,000원/개').price).toBeUndefined();
  });
});
