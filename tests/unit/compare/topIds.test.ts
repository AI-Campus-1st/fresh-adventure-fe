import { describe, expect, it } from 'vitest';
import { topIds } from '../../../src/pages/ComparePage';

describe('topIds (후보 비교 항목별 1위)', () => {
  it('marks the highest value, ties included', () => {
    expect(topIds([['a', 3.3], ['b', 7.2]])).toEqual(['b']);
    expect(topIds([['a', 5], ['b', 5], ['c', 1]])).toEqual(['a', 'b']);
  });
  it('marks nothing with fewer than two values or when all are equal', () => {
    expect(topIds([['a', 3], ['b', null]])).toEqual([]);
    expect(topIds([['a', 2], ['b', 2]])).toEqual([]);
  });
});
