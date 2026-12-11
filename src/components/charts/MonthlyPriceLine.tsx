// C2 MonthlyPriceLine — KAMIS monthly average wholesale price, one line per variety (CHART_INTERFACE §4 C2).
// The API note '시장 가격 ≠ 매입 원가' arrives in meta.notes and is shown under the caption by the frame.

import { useMemo } from 'react';

import { ChartFrame } from './ChartFrame';
import { EChart } from './EChart';
import { priceDaysExtra, priceLineOption } from './options';
import { SeriesTable } from './SeriesTable';
import type { MonthlyPriceLineProps } from './types';

export function MonthlyPriceLine(props: MonthlyPriceLineProps) {
  const option = useMemo(() => priceLineOption(props), [props]);
  return (
    <ChartFrame
      meta={props.meta}
      ariaLabel={props.ariaLabel}
      testId={props.testId}
      evidence={props.evidence}
      footnotes={props.footnotes}
      table={<SeriesTable series={props.series} unitLabel={props.unitLabel} extra={priceDaysExtra(props.priceDays)} />}
    >
      <EChart option={option} height={props.height ?? 220} />
    </ChartFrame>
  );
}
