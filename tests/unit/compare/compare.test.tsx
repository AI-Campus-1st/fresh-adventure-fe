// 후보 비교 (DESIGN §14.4): before two candidates are chosen the page asks for them and draws no table.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ComparePage, MAX_CANDIDATES, missingPriceMonths, ROWS, rowComparable } from '../../../src/pages/ComparePage';

describe('후보 비교', () => {
  it('asks for at least two candidates and offers + 후보 추가 before any is chosen', () => {
    const h = renderToStaticMarkup(<ComparePage />);
    expect(h).toContain('비교할 품목을 2개 이상 골라 주세요');
    expect(h).toContain('+ 후보 추가');
    expect(h).not.toContain('cmp-table');
    expect(MAX_CANDIDATES).toBe(4);
  });
});

describe('BI02 rules on the comparison table', () => {
  const ok = <T,>(body: T) => ({ state: 'ok' as const, body });
  const cand = (from: string, priceRows: { status: 'available' | 'na'; na_reason: string | null }[] = []) =>
    ({
      market: ok({ data: { recent_from: from, recent_to: '2026-10' } }),
      interest: { state: 'loading' },
      vol: { state: 'loading' },
      evidence: { state: 'loading' },
      grade: { state: 'loading' },
      index: ok({ data: { rows: priceRows } }),
    }) as never;

  it('R2: a row is not comparable when the candidates’ periods differ', () => {
    const growth = ROWS.find((r) => r.label.startsWith('거래 성장률'))!;
    expect(rowComparable(growth, [cand('2025-11'), cand('2025-11')])).toBe(true);
    expect(rowComparable(growth, [cand('2025-11'), cand('2025-10')])).toBe(false);
  });

  it('R7: counts months with no KAMIS survey, not months outside the shipping season', () => {
    const c = cand('2025-11', [
      { status: 'na', na_reason: '조사 가격 없음' },
      { status: 'na', na_reason: '출하 기간 아님' },
      { status: 'available', na_reason: null },
    ]);
    expect(missingPriceMonths(c)).toBe(1);
  });
});
