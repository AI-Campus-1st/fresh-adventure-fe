// 배송비 별도 판정 (fe #94 민지 리뷰 12/31 01:24): 배송비 말과 별도·미포함이 같은 마디에 있을 때만.
import { describe, expect, it } from 'vitest';

import { shipExtra } from '../../../src/features/review/flow';

describe('shipExtra', () => {
  it.each([
    '배송비 상자당 3,000원 별도',
    '부가세 별도, 배송비 별도(상자당 3,000원)',
    '택배비 미포함',
    '부가세 포함 / 운임 불포함',
  ])('%s → 별도', (t) => expect(shipExtra(t)).toBe(true));

  it.each(['배송비 포함 / 부가세 별도', '부가세 별도, 배송비 포함', '배송비 포함 · 부가세 별도', '', null, undefined])(
    '%s → 별도 아님',
    (t) => expect(shipExtra(t)).toBe(false),
  );
});
