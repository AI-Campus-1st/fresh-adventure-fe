// 1/2 혜인: 검토 기록 상사 보고형 — 도입은 실제 견적 2곳 이상, 결론 한 줄, 예전 기록 호환.
import { describe, expect, it } from 'vitest';
import { comparedOf, quoteCountOf, recordLead } from '../../../src/features/records/RecordReport';
import type { RecordVersion } from '../../../src/features/records/reviewRecords';
import { adoptBlockedBy, MIN_QUOTES_TO_ADOPT, type ComparedRow } from '../../../src/features/review/RecordStep';

const row = (id: string, price: number, source: ComparedRow['source'] = 'quote'): ComparedRow => ({
  id, name: id, source, price, quote: null, netMargin: 20, gap: null, beQty: null, beRate: null, orderAmount: null, shipExtra: false,
});
const rec = (p: Partial<RecordVersion>): RecordVersion =>
  ({
    at: '2027-01-02', decision: 'adopt', supplierId: 'A', supplierName: 'A농원', price: 8000, quote: null, condition: '', memo: '',
    selling: '14000', target: '20', commission: '10', shipping: '', packaging: '', netMargin: 21, beQty: null, beRate: null,
    itemId: 'F03', version: 1, id: 'F03-v1', ...p,
  }) as RecordVersion;

describe('도입만 견적 2곳 이상', () => {
  it('blocks adopt under two quotes only', () => {
    expect(MIN_QUOTES_TO_ADOPT).toBe(2);
    expect(adoptBlockedBy('adopt', 0)).toBe(true);
    expect(adoptBlockedBy('adopt', 1)).toBe(true);
    expect(adoptBlockedBy('adopt', 2)).toBe(false);
    expect(adoptBlockedBy('hold', 0)).toBe(false);
    expect(adoptBlockedBy('drop', 0)).toBe(false);
  });
  it('does not count listed prices or own prices as quotes', () => {
    expect(quoteCountOf([row('A', 1), row('B', 2, 'listed'), row('C', 3, 'own')])).toBe(1);
  });
});

describe('예전 기록', () => {
  it('shows the chosen supplier as one row when nothing was compared', () => {
    const rows = comparedOf(rec({ quote: { price: 8000 } as RecordVersion['quote'] }));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'A', source: 'quote', price: 8000 });
  });
});

describe('결론 한 줄', () => {
  it('says where the chosen price sits and how many quotes there were', () => {
    const r = rec({ compared: [row('A', 8000), row('B', 8900), row('C', 8600, 'listed')] });
    const t = recordLead(r, 'kg');
    expect(t).toContain('A농원 8,000원/kg로 도입을 요청해요.');
    expect(t).toContain('마진율 21.0%(목표 20%)');
    expect(t).toContain('비교한 3곳 중 단가가 가장 낮아요.');
    expect(t).toContain('받은 견적은 2곳이에요.');
    expect(t).not.toContain('..');
  });
  it('does not claim the lowest price when it is not, or when all prices are equal', () => {
    expect(recordLead(rec({ compared: [row('A', 9000), row('B', 8000)] }), 'kg')).toContain('가장 낮은 단가는 아니에요');
    expect(recordLead(rec({ compared: [row('A', 8000), row('B', 8000)] }), 'kg')).toContain('단가가 모두 같아요');
  });
  it('words hold and drop as decisions, not requests', () => {
    expect(recordLead(rec({ decision: 'hold' }), 'kg')).toContain('기준으로 보류했어요');
    expect(recordLead(rec({ decision: 'drop' }), 'kg')).toContain('까지 보고 포기했어요');
  });
});
