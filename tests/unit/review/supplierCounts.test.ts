// 공급사 구역 (fe #96 민지 12/31): 로그인 전에는 목록이 비어 와도 업체 수는 서버 값으로, 등록일에는 해를 넣어요.
import { describe, expect, it } from 'vitest';

import { listedDay, supplierCounts, type SupplierList } from '../../../src/features/review/flow';

const base = { base_unit: 'kg', max_price: null, priced_count: null, within_count: null } as const;

describe('supplierCounts', () => {
  it('uses supplier_count and type_counts when the list is locked and empty', () => {
    const locked = { ...base, locked: true, supplier_count: 50, type_counts: { '도매시장 법인': 13, '농업법인·농협': 32, '그 밖의 업체': 5 }, suppliers: [] } as unknown as SupplierList;
    expect(supplierCounts(locked)).toEqual({ count: 50, byType: [['도매시장 법인', 13], ['농업법인·농협', 32], ['그 밖의 업체', 5]] });
  });
  it('counts the rows by type when there are no type_counts', () => {
    const open = { ...base, supplier_count: 2, suppliers: [{ supplier_type: '도매시장 법인' }, { supplier_type: '도매시장 법인' }] } as unknown as SupplierList;
    expect(supplierCounts(open)).toEqual({ count: 2, byType: [['도매시장 법인', 2]] });
  });
  it('is zero before the list arrives', () => expect(supplierCounts(undefined)).toEqual({ count: 0, byType: [] }));
});

describe('listedDay', () => {
  it('keeps the year so a 2025 listing does not read as recent', () => {
    expect(listedDay('2025-09-24')).toBe('2025.9.24');
    expect(listedDay('2026-07-27')).toBe('2026.7.27');
  });
});
