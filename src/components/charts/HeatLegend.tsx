// Legend for the price-index colour steps (DESIGN §8.4), shared by C3 and the C5 price row.

import { heatStepLabels } from './theme';

export function HeatLegend({ breaks, short = false }: { breaks: readonly [number, number, number, number]; short?: boolean }) {
  if (short) {
    // C5 wording (prototype-v2): 평소보다 쌈 · 비슷 · 비쌈 · 조사 없음
    return (
      <span className="fa-legend__group">
        가격: <i className="fa-hm fa-hm-0" aria-hidden="true" />
        <i className="fa-hm fa-hm-1" aria-hidden="true" />
        평소보다 쌈 <i className="fa-hm fa-hm-2" aria-hidden="true" />
        비슷 <i className="fa-hm fa-hm-3" aria-hidden="true" />
        <i className="fa-hm fa-hm-4" aria-hidden="true" />
        비쌈 <i className="fa-hm fa-hm-na" aria-hidden="true" />
        조사 없음
      </span>
    );
  }
  const labels = heatStepLabels(breaks);
  return (
    <p className="fa-legend">
      <span className="fa-legend__item">같은 달 평년 가격과 비교:</span>
      {labels.map((label, i) => (
        <span key={label} className="fa-legend__item">
          <i className={`fa-hm fa-hm-${i}`} aria-hidden="true" />
          {label}
        </span>
      ))}
      <span className="fa-legend__item">
        <i className="fa-hm fa-hm-na" aria-hidden="true" />
        빗금 = 가격 조사 없음 (KAMIS)
      </span>
    </p>
  );
}
