import { describe, expect, it } from 'vitest';
import { starredFirst } from '../../../src/pages/ReviewsPage';

// 12/31: 기록 › 도입 검토 기록은 전체를 보여 주고 즐겨찾기한 품목을 맨 위에 둬요.
describe('starredFirst', () => {
  const g = (itemId: string) => ({ itemId });
  it('puts starred items first and keeps the recent order inside each part', () => {
    expect(starredFirst([g('F01'), g('F02'), g('F03'), g('V01')], ['V01', 'F02']).map((x) => x.itemId)).toEqual(['F02', 'V01', 'F01', 'F03']);
  });
  it('keeps the order when nothing is starred', () => {
    expect(starredFirst([g('F03'), g('F01')], []).map((x) => x.itemId)).toEqual(['F03', 'F01']);
  });
});
