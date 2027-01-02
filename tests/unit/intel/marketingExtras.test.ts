import { describe, expect, it } from 'vitest';
import { onsetBasisText } from '../../../src/features/intel/MarketingExtras';

describe('관심 시작 근거 (1/2)', () => {
  it('reads the shopping and search weeks and the years as delivered', () => {
    expect(onsetBasisText({ status: 'available', shop_onset_week: 4, search_onset_week: 3, years_total: 9, years_in_window: 6 }, 2026)).toBe(
      '관심 시작 근거: 쇼핑 관심 1월 넷째 주 · 검색 관심 1월 셋째 주부터 올라요. 9년 중 6년은 철이 시작될 무렵 관심이 오르기 시작했어요.',
    );
  });
  it('says nothing for an na item', () => {
    expect(onsetBasisText({ status: 'na', shop_onset_week: null, search_onset_week: null, years_total: 9, years_in_window: 3 }, 2026)).toBeNull();
  });
});
