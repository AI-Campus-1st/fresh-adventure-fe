// 배송비 별도 판정 (fe #94 민지 01:24·선진 01:45 리뷰): 배송비 말 뒤에 처음 나오는 상태 말로. 없으면 별도(안전한 쪽).
import { describe, expect, it } from 'vitest';

import { shipExtra } from '../../../src/features/review/flow';

describe('shipExtra', () => {
  it.each([
    '배송비 상자당 3,000원 별도',
    '부가세 별도, 배송비 별도(상자당 3,000원)',
    '택배비 미포함',
    '부가세 포함 / 운임 불포함',
    '배송비·포장비 별도(상자당 5,000원)',
    '배송비/포장비 별도',
    '배송비, 부가세 별도',
    '택배비 착불',
    '배송비 상자당 3,000원',
    '배송비 별도, 3만 원 이상 무료',
  ])('%s → 별도', (t) => expect(shipExtra(t)).toBe(true));

  it.each(['배송비 포함 / 부가세 별도', '부가세 별도, 배송비 포함', '배송비 포함 · 부가세 별도', '배송비 무료', '택배비 무료 / 부가세 별도', '무료배송', '', null, undefined])(
    '%s → 별도 아님',
    (t) => expect(shipExtra(t)).toBe(false),
  );
});
