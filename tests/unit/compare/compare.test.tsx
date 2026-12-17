// 후보 비교 (DESIGN §14.4): before two candidates are chosen the page asks for them and draws no table.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ComparePage, MAX_CANDIDATES } from '../../../src/pages/ComparePage';

describe('후보 비교', () => {
  it('asks for at least two candidates and offers + 후보 추가 before any is chosen', () => {
    const h = renderToStaticMarkup(<ComparePage />);
    expect(h).toContain('비교할 품목을 2개 이상 골라 주세요');
    expect(h).toContain('+ 후보 추가');
    expect(h).not.toContain('cmp-table');
    expect(MAX_CANDIDATES).toBe(4);
  });
});
