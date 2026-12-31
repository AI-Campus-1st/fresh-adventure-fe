// 확인할 점 문구 (이선진 fe #61, 2026-12-23): P3 follows BUSINESS_ANALYTICS v0.14 §5.4 (after fees and delivery·packing).
import { describe, expect, it } from 'vitest';

import { pointText, wonMan } from '../../../src/features/review/labels';

describe('pointText P3', () => {
  it('says the money after fees and delivery·packing is at or below the purchase price', () => {
    expect(pointText({ id: 'P3', inputs: [] } as unknown as Parameters<typeof pointText>[0])).toBe('수수료와 배송·포장비를 빼고 받는 돈이 매입가 이하예요');
  });
});

describe('wonMan (⑤ 판매 줄 금액)', () => {
  it('shows big server amounts in 만 원 and keeps small ones in 원', () => {
    expect(wonMan(1240000)).toBe('124만 원');
    expect(wonMan(556000)).toBe('55.6만 원');
    expect(wonMan(-310000)).toBe('−31만 원');
    expect(wonMan(9000)).toBe('9,000원');
  });
});
