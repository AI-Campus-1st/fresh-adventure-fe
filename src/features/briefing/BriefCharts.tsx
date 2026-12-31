// 브리핑 카드 3개 아래 (민지, 2026-12-31): for each item of the 거래 성장·관심 우위 card, its lines and 시세로 계산한 마진율.
import type { BriefingData } from '../../services/api/briefingTypes';
import { GrowthInterestTrend } from './GrowthInterestTrend';
import { PRICE_PREVIEW, TREND_PREVIEW } from './trendPreview';

export function BriefCharts({ b }: { b: BriefingData }) {
  const g = b.growth_with_interest;
  if (g.items.length === 0) return null;
  return (
    <section className="brief-charts" aria-label="이번 주 브리핑 그래프">
      <GrowthInterestTrend summary={b.summary} s={g} trend={TREND_PREVIEW} price={PRICE_PREVIEW} />
    </section>
  );
}
