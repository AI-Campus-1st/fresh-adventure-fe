import { restoreDraft } from '../../../src/features/review/useSimulation';
// 공급사 찾기·매입 조건 비교 (12/31 멘토 피드백 7, 민지 1/2): 정렬·구분 고르기와 MOQ 안내.
import { describe, expect, it } from 'vitest';

import { belowMoq, firstRows, pickRows, type SupplierRow } from '../../../src/features/review/flow';

const row = (supplier_id: string, supplier_type: string, unit_price: number | null, within: boolean | null) =>
  ({ supplier_id, supplier_type, unit_price, within }) as SupplierRow;
// 서버 순서 = 최근 등록순
const rows = [row('a', '도매시장 법인', 900, false), row('b', '농업법인·농협', null, null), row('c', '농업법인·농협', 500, true), row('d', '도매시장 법인', 700, true)];
const ids = (o: Partial<Parameters<typeof pickRows>[1]>) => pickRows(rows, { sort: 'price', type: '', onlyWithin: false, ...o }).map((r) => r.supplier_id);

describe('pickRows', () => {
  it('sorts by price with unknown prices last, or keeps the server order', () => {
    expect(ids({})).toEqual(['c', 'd', 'a', 'b']);
    expect(ids({ sort: 'recent' })).toEqual(['a', 'b', 'c', 'd']);
  });
  it('filters by type and by the target cost', () => {
    expect(ids({ type: '도매시장 법인' })).toEqual(['d', 'a']);
    expect(ids({ onlyWithin: true })).toEqual(['c', 'd']);
    expect(ids({ type: '도매시장 법인', onlyWithin: true })).toEqual(['d']);
  });
});

describe('belowMoq', () => {
  it.each([
    ['150kg', '100', 'kg', true],
    ['최소 150 kg', '150', 'kg', false],
    ['1,000kg 이상', '500', 'kg', true],
    ['1톤', '800', 'kg', true],
    ['0.5t', '800', 'kg', false],
    ['100개', '50', '개', true],
    ['100통', '200', '개', false],
  ])('%s, 초도 물량 %s%s → %s', (moq, qty, u, want) => expect(belowMoq(moq, qty, u)).toBe(want));

  it.each([
    ['10kg 상자 20개', '100', 'kg'],
    ['20상자', '100', 'kg'],
    ['150', '100', 'kg'],
    ['100~200kg', '50', 'kg'],
    ['100개', '50', 'kg'],
    ['협의', '50', 'kg'],
    ['', '50', 'kg'],
    [undefined, '50', 'kg'],
    ['150kg', '', 'kg'],
  ])('%s, 초도 물량 %s%s → 말하지 않아요', (moq, qty, u) => expect(belowMoq(moq, qty, u)).toBeNull());
});

describe('restoreDraft: 시작값', () => {
  it('새로고침해도 판매가·물량 시작값은 남고, 비용 시작값은 지금 값으로 바뀌어요', () => {
    const v = (value: string) => ({ value, source: '', checkedOn: '', start: true });
    const d = restoreDraft({ selling_price: v('1835'), quantity: v('500'), shipping_cost: v('3000') }, 'V05');
    expect(d.selling_price).toMatchObject({ value: '1835', start: true });
    expect(d.quantity).toMatchObject({ value: '500', start: true });
    expect(d.shipping_cost.value).toBe('5700');
  });
});

describe('firstRows: 더보기', () => {
  const rows = Array.from({ length: 30 }, (_, i) => i);
  it('앞에서부터 보여 주고, 고른 곳은 뒤에 있어도 순서대로 남겨요', () => {
    expect(firstRows(rows, 10, () => false)).toHaveLength(10);
    expect(firstRows(rows, 10, (r) => r === 3 || r === 25)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 25]);
    expect(firstRows(rows, 30, () => false)).toHaveLength(30);
  });
});
