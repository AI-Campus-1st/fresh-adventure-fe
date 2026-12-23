// 후보 비교 (DESIGN §14.4): before two candidates are chosen the page asks for them and draws no table.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ComparePage, GRADE_PENDING, gradeShown, MAX_CANDIDATES, missingPriceMonths, ROWS, rowComparable } from '../../../src/pages/ComparePage';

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

  it('R6: the price volatility cell carries the BS02 caution reason', () => {
    const vol = ROWS.find((r) => r.label.startsWith('가격 변동성'))!;
    const c = {
      ...(cand('2025-11') as object),
      vol: ok({ data: { status: 'available', cv_pct: 12.3, na_reason: null, caution: true, caution_reason: '표본 부족' } }),
    } as never;
    expect(vol.cell(c, undefined).note).toBe('표본 부족');
  });

  it('the grade row is labelled 명세 승인 전 · 경계 미확정 (main #161)', () => {
    const tag = ROWS.find((r) => r.label === '소싱 등급')!.tag!;
    expect(tag([undefined])).toEqual([GRADE_PENDING]);
    expect(GRADE_PENDING).toBe('명세 승인 전 · 경계 미확정');
    const graded = { ...(cand('2025-11') as object), grade: ok({ meta: { notes: ['API 문구'] } }) } as never;
    expect(tag([graded])).toEqual(['API 문구']);
  });

  it('after V4 inputs_only the grade row goes and its cells carry no badge (main #159 §6 (b), be #37)', () => {
    const cohort = { display: 'inputs_only', display_reason: '등급과 종합점수는 표시하지 않아요' };
    const hidden = {
      ...(cand('2025-11') as object),
      grade: ok({ data: { status: 'available', grade: null, score: null, na_reason: null, cohort }, meta: { notes: [] } }),
    } as never;
    expect(gradeShown([undefined])).toBeNull();
    expect(gradeShown([undefined, hidden])).toEqual({ grade: false, score: false, reason: '등급과 종합점수는 표시하지 않아요' });
    const cell = ROWS.find((r) => r.label === '소싱 등급')!.cell(hidden, undefined);
    expect(renderToStaticMarkup(<>{cell.text}</>)).not.toContain('grade-');
  });
});
