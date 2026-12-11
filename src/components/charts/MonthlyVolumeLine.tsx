// C1 MonthlyVolumeLine — monthly wholesale volume in tonnes (CHART_INTERFACE §4 C1, DESIGN §16.1).

import { useMemo } from 'react';

import { ChartFrame } from './ChartFrame';
import { EChart } from './EChart';
import { volumeLineOption } from './options';
import { SeriesTable } from './SeriesTable';
import type { MonthlyVolumeLineProps } from './types';

export function MonthlyVolumeLine(props: MonthlyVolumeLineProps) {
  const option = useMemo(() => volumeLineOption(props), [props]);
  return (
    <ChartFrame
      meta={props.meta}
      ariaLabel={props.ariaLabel}
      testId={props.testId}
      evidence={props.evidence}
      footnotes={props.footnotes}
      table={<SeriesTable series={props.series} unitLabel={props.unitLabel} />}
    >
      <EChart option={option} height={props.height ?? 220} />
    </ChartFrame>
  );
}
