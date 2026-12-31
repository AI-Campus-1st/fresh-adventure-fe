// ① '관심은 ○월 ○째 주쯤부터' (fe #94 선진 리뷰 12/31 3번): 오늘 해가 아니라 데이터 기준 해(meta.as_of)로 놓아요.
import { describe, expect, it } from 'vitest';

import { onsetText } from '../../../src/features/review/TargetStep';

describe('onsetText', () => {
  it('places the week in the data year, so it does not move on 1/1', () => {
    expect(onsetText(36, 2026)).toBe('9월 첫째 주');
    expect(onsetText(36, 2027)).toBe('9월 둘째 주'); // 해가 바뀌면 같은 주가 밀려요: 그래서 오늘 해를 쓰지 않아요
    expect(onsetText(43, 2026)).toBe('10월 넷째 주');
  });
  it('keeps the week number when the year is unknown', () => {
    expect(onsetText(43, NaN)).toBe('43주차');
  });
});
