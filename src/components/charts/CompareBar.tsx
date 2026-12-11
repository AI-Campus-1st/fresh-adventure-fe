// C4 CompareBar — one indicator across 2–4 candidates, chip order, 0 baseline (CHART_INTERFACE §4 C4).
// 'comparable: false' (periods differ) is shown by the page as a warn box above the chart (fe #20); the chart keeps
// the flag in data-comparable. Evidence is per bar: insufficient replaces only that bar (§5).

import { useMemo } from 'react';

import { COMPARE_METRIC_LABEL } from './adapters';
import { ChartFrame } from './ChartFrame';
import { evidenceView, formatValue } from './display';
import { EChart } from './EChart';
import { barSlotText, compareBarOption, isSignedMetric } from './options';
import { PALETTE } from './theme';
import type { CompareBarProps } from './types';

export function CompareBar(props: CompareBarProps) {
  const option = useMemo(() => compareBarOption(props), [props]);
  const signed = isSignedMetric(props.metric);
  const partials = props.bars.flatMap((b) => {
    const view = evidenceView(b.evidence);
    return view.kind === 'partial' ? [`${b.name}: ${view.text}`] : [];
  });
  const height = props.height ?? Math.max(120, 44 * props.bars.length + 32);

  const table = (
    <table className="fa-table">
      <thead>
        <tr>
          <th scope="col">품목</th>
          <th scope="col">{COMPARE_METRIC_LABEL[props.metric]}</th>
          <th scope="col">기간</th>
        </tr>
      </thead>
      <tbody>
        {props.bars.map((b) => {
          const slot = barSlotText(b);
          return (
            <tr key={b.itemId}>
              <th scope="row">
                <i className="fa-dot" style={{ background: PALETTE[b.slot] }} aria-hidden="true" />
                {b.name}
              </th>
              <td data-item={b.itemId} data-metric={props.metric} data-status={b.status} data-value={b.value ?? ''}>
                {slot ? (
                  <span className="fa-missing">
                    {slot.badge && <span className="fa-na-badge">{slot.badge}</span>} {slot.text}
                  </span>
                ) : (
                  formatValue(b.value!, props.unitLabel, signed)
                )}
              </td>
              <td>
                {b.period.from} ~ {b.period.to}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  return (
    <div className="fa-compare" data-comparable={props.comparable}>
      <ChartFrame
        meta={props.meta}
        ariaLabel={props.ariaLabel}
        testId={props.testId}
        captionExtra={partials.length > 0 ? partials : undefined}
        table={table}
      >
        <EChart option={option} height={height} />
      </ChartFrame>
    </div>
  );
}
