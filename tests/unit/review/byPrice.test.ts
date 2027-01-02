import { describe, expect, it } from 'vitest';
import { byPrice } from '../../../src/features/review/flow';

describe('byPrice (공급사 목록 순서, 1/2 구두 협의)', () => {
  it('sorts by unit price, lowest first, with unknown prices last and ties in server order', () => {
    const rows = [
      { id: 'a', unit_price: 6080 },
      { id: 'b', unit_price: null },
      { id: 'c', unit_price: 5170 },
      { id: 'd', unit_price: 5700 },
      { id: 'e', unit_price: 5700 },
      { id: 'f', unit_price: null },
    ];
    expect(byPrice(rows).map((r) => r.id)).toEqual(['c', 'd', 'e', 'a', 'b', 'f']);
  });

  it('does not change the list it is given', () => {
    const rows = [{ unit_price: 2 }, { unit_price: 1 }];
    byPrice(rows);
    expect(rows[0]!.unit_price).toBe(2);
  });
});
