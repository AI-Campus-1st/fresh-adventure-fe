// AI 글의 'ISO n주차'는 그 글의 데이터 기준 해로 바꿔요(fe #94 민지 리뷰 12/31 01:44 1번). 오늘 해를 쓰면 1/1부터 출하 달력과 어긋나요.
import { describe, expect, it } from 'vitest';
import { dataYear, isoWeekText } from '../../../src/components/charts/adapters';

describe('dataYear · isoWeekText', () => {
  it('takes the latest evidence fetched_at year, else the created year', () => {
    const ev = (d: string | null) => ({ fetched_at: d });
    expect(dataYear({ created_at: '2027-01-02T01:00:00Z', result: { evidence: [ev('2026-12-21'), ev('2026-12-28T09:00:00Z'), ev(null)] } })).toBe(2026);
    expect(dataYear({ created_at: '2027-01-02T01:00:00Z', result: { evidence: [] } })).toBe(2027);
    expect(dataYear({ created_at: null, result: null })).toBeUndefined();
  });

  it('places week 32 by the data year, not today (배추: 2026 → 8월 첫째 주)', () => {
    expect(isoWeekText('ISO 32주차부터 관심이 올라요', 2026)).toBe('8월 첫째 주부터 관심이 올라요');
    expect(isoWeekText('ISO 32주차', 2027)).toBe('8월 둘째 주');
  });
});
