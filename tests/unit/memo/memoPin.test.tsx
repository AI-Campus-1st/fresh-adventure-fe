import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoPin, pinHost, pinWhere } from '../../../src/features/memo/MemoPin';
import { memoEntry } from '../../../src/features/memo/memoLogic';

describe('블록 ✎ (1/2)', () => {
  it('names the block under its section once', () => {
    expect(pinWhere('비즈니스 분석', '월별 가격 지수')).toBe('비즈니스 분석 · 월별 가격 지수');
    expect(pinWhere('월별 가격 지수', '월별 가격 지수')).toBe('월별 가격 지수');
  });
  it('shows only while a 리포트로 정리 card is open, with the memo count', () => {
    expect(renderToStaticMarkup(<MemoPin label="월별 가격 지수" />)).toBe('');
    const off = pinHost.mount(() => {});
    pinHost.setWheres(['상품 인텔리전스 · 참외 · 비즈니스 분석 · 월별 가격 지수']);
    expect(renderToStaticMarkup(<MemoPin label="월별 가격 지수" />)).toContain('block-memo__n">1<');
    off();
    expect(renderToStaticMarkup(<MemoPin label="월별 가격 지수" />)).toBe('');
  });
  it('sends a block memo without a quote', () => {
    expect(memoEntry({ id: 'a', quote: null, note: '비싼 달을 표로', where: '상품 인텔리전스 · 참외 · 비즈니스 분석 · 월별 가격 지수' })).toBe(
      '[상품 인텔리전스 · 참외 · 비즈니스 분석 · 월별 가격 지수] 비싼 달을 표로',
    );
  });
});
