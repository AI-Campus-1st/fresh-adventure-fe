// 1/2 혜인(12/31 멘토 8): ④ 견적 넣기 전 검토 의견 — 규칙 문장, 새 숫자 없이 높고 낮음만.
import { describe, expect, it } from 'vitest';
import { quoteAdviceLines, type AdviceIn } from '../../../src/features/review/RequestStep';

const base: AdviceIn = { maxBuy: 9000, target: '20', u: 'kg', price: null, listed: null, extraShip: false, quotes: 0 };
const texts = (p: Partial<AdviceIn>) => quoteAdviceLines({ ...base, ...p }).map((l) => l.text).join(' | ');

describe('견적 검토 의견', () => {
  it('names the target cost before a price is typed', () => {
    expect(texts({})).toContain('목표 원가는 9,000원/kg예요');
  });
  it('compares the typed price with the target cost', () => {
    expect(texts({ price: 8500 })).toContain('9,000원/kg 이하예요');
    expect(texts({ price: 9000 })).toContain('이하예요');
    expect(texts({ price: 9500 })).toContain('보다 높아요');
  });
  it('asks to set the target first when there is none', () => {
    expect(texts({ maxBuy: null })).toContain('① 목표 원가를 먼저 잡으면');
  });
  it('warns above the listed price and for separate shipping', () => {
    expect(texts({ price: 9000, listed: 8600 })).toContain('등록 단가 8,600원보다 높은 견적');
    expect(texts({ price: 8000, listed: 8600 })).not.toContain('등록 단가');
    expect(texts({ extraShip: true })).toContain('배송비가 별도라');
  });
  it('counts quotes against the two needed for adopt', () => {
    expect(texts({ quotes: 1 })).toContain('지금 1곳이에요');
    expect(texts({ quotes: 2 })).toContain('도입(결재 요청)으로 올릴 수 있어요');
  });
});
