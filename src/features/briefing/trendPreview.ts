// Temporary values until the briefing API has these fields; replace this file then. Derived indicators worked out from the
// 2026-12-28 data (BS01 12-month growth and MK01 relative interest growth, once per month end), no source values.
// 무 1kg is an assumption, not a surveyed weight.
import type { AvgPrice } from './ExpectedReturn';
import type { TrendPoint } from './GrowthInterestTrend';

export const TREND_PREVIEW: Record<string, TrendPoint[]> = {
  V05: [
    { ym: '2025-11', trade: -4.8, interest: 50.7 },
    { ym: '2025-12', trade: -4.5, interest: 34.8 },
    { ym: '2026-01', trade: -0.4, interest: 23.7 },
    { ym: '2026-02', trade: 0.3, interest: 1.9 },
    { ym: '2026-03', trade: 4.1, interest: -31.9 },
    { ym: '2026-04', trade: 5.9, interest: -53.5 },
    { ym: '2026-05', trade: 3.9, interest: -50.1 },
    { ym: '2026-06', trade: 4.3, interest: -32.7 },
    { ym: '2026-07', trade: 5.0, interest: 1.3 },
    { ym: '2026-08', trade: 7.2, interest: 24.5 },
    { ym: '2026-09', trade: 7.4, interest: 27.1 },
    { ym: '2026-10', trade: 9.5, interest: 34.5 },
    { ym: '2026-11', trade: 10.4, interest: 43.7 },
  ],
  V02: [
    { ym: '2025-11', trade: 3.3, interest: -62.4 },
    { ym: '2025-12', trade: 3.0, interest: -54.0 },
    { ym: '2026-01', trade: 4.2, interest: -54.3 },
    { ym: '2026-02', trade: 7.4, interest: 5.3 },
    { ym: '2026-03', trade: 8.7, interest: 14.7 },
    { ym: '2026-04', trade: 8.9, interest: 9.3 },
    { ym: '2026-05', trade: 6.8, interest: 20.3 },
    { ym: '2026-06', trade: 6.8, interest: 15.7 },
    { ym: '2026-07', trade: 6.0, interest: 7.6 },
    { ym: '2026-08', trade: 5.2, interest: 2.0 },
    { ym: '2026-09', trade: 4.0, interest: 6.4 },
    { ym: '2026-10', trade: 3.5, interest: 6.1 },
    { ym: '2026-11', trade: 3.3, interest: 16.6 },
  ],
  V03: [
    { ym: '2025-11', trade: -1.9, interest: -10.4 },
    { ym: '2025-12', trade: -1.5, interest: -15.3 },
    { ym: '2026-01', trade: 2.2, interest: -16.1 },
    { ym: '2026-02', trade: 2.7, interest: -19.4 },
    { ym: '2026-03', trade: 3.4, interest: -24.9 },
    { ym: '2026-04', trade: 2.2, interest: -37.7 },
    { ym: '2026-05', trade: 0.6, interest: -39.2 },
    { ym: '2026-06', trade: 1.0, interest: -35.2 },
    { ym: '2026-07', trade: 0.9, interest: -38.2 },
    { ym: '2026-08', trade: 1.6, interest: -22.6 },
    { ym: '2026-09', trade: 1.8, interest: -9.0 },
    { ym: '2026-10', trade: 2.5, interest: 3.3 },
    { ym: '2026-11', trade: 1.0, interest: 7.0 },
  ],
};

/** KAMIS average of the 12 monthly prices 2025-12..2026-11, KRW per kg. 무: the mart price is per piece. */
export const PRICE_PREVIEW: Record<string, AvgPrice | null> = {
  V05: { wholesale: 1054, retail: 1967 },
  V02: { wholesale: 7817, retail: 19757 },
  V03: { wholesale: 774, retail: 1847, pieces: 1, weight: '1' },
};
