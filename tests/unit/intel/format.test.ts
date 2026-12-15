import { describe, expect, it } from 'vitest';
import type { ShippingSeasonApi } from '../../../src/components/charts';
import { shippingText } from '../../../src/features/intel/format';

const season = (over: Partial<ShippingSeasonApi>): ShippingSeasonApi => ({
  status: 'available',
  na_reason: null,
  season_type: 'seasonal',
  basis: 'kamis',
  season_start_month: null,
  season_end_month: null,
  ...over,
});

// BUSINESS_ANALYTICS §4.10 "Product Intelligence display" (fe #37 review).
describe('shippingText', () => {
  it('writes a season as start–end months with an en dash', () => {
    expect(shippingText(season({ season_start_month: 7, season_end_month: 9 }))).toBe('7–9월');
  });

  it('keeps a season across the year end as given (딸기 12–5월)', () => {
    expect(shippingText(season({ season_start_month: 12, season_end_month: 5 }))).toBe('12–5월');
  });

  it('shows year-round items as 연중 출하', () => {
    expect(shippingText(season({ season_type: 'year_round', basis: 'settlement' }))).toBe('연중 출하');
  });

  it('shows - for 고추 (na) and for a missing row', () => {
    expect(
      shippingText(season({ status: 'na', na_reason: '건조·저장 품목', season_type: null, basis: null })),
    ).toBe('-');
    expect(shippingText(null)).toBe('-');
  });
});
