// C6 GradeRadar — percentiles of the three sourcing-grade inputs (CHART_INTERFACE §4 C6, DESIGN §8.6, fe #72).
// 4-1 (single): one item in slot 0; an item with any N/A input is not drawn, its reason takes the chart's place.
// Compare: 2–4 candidates in chip order; the HTML legend highlights one on hover, keyboard focus or touch, and an
// item that cannot be drawn sits in the legend as grey `name · reason`. Stage (b) draws nothing but an empty figure.
// The table behind '표로 보기' carries the values and the BI04 data-* attributes (CHART_INTERFACE §6).

import { useMemo, useState } from 'react';

import { RADAR_AXES, RADAR_AXIS_LABEL, RADAR_MARK_LABEL, RADAR_VALUE_LABEL, radarGuide } from './adapters';
import { ChartFrame } from './ChartFrame';
import { EChart } from './EChart';
import { formatPercentile, gradeRadarOption, radarValueText } from './options';
import { PALETTE } from './theme';
import type { GradeRadarProps, RadarSeries } from './types';

const DEFAULT_HEIGHT = 280;

function RadarTable({ series }: { series: RadarSeries[] }) {
  return (
    <table className="fa-table">
      <thead>
        <tr>
          <th scope="col">품목</th>
          {RADAR_AXES.map((axis) => (
            <th scope="col" key={axis}>
              {RADAR_AXIS_LABEL[axis]} 백분위 ({RADAR_VALUE_LABEL[axis]})
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {series.map((s) => (
          <tr
            key={s.itemId}
            data-item={s.itemId}
            data-drawable={s.drawable ? undefined : 'false'}
            data-na-reason={s.drawable ? undefined : (s.naReason ?? '')}
          >
            <th scope="row">
              <i className="fa-dot" style={{ background: PALETTE[s.slot] }} aria-hidden="true" />
              {s.name}
            </th>
            {s.axes.map((a) => (
              <td
                key={a.axis}
                data-item={s.itemId}
                data-slot={s.slot}
                data-axis={a.axis}
                data-status={a.status}
                data-percentile={a.percentile ?? ''}
                data-value={a.value ?? ''}
                data-marks={a.marks.join(' ')}
              >
                {a.percentile === null ? <span className="fa-missing">-</span> : formatPercentile(a.percentile)}
                <span className="fa-table__note"> ({radarValueText(a)})</span>
                {a.marks.length > 0 && <span className="fa-table__note"> · {a.marks.map((m) => RADAR_MARK_LABEL[m]).join(' · ')}</span>}
                {a.status === 'na' && a.naReason && <span className="fa-table__note"> · {a.naReason}</span>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RadarLegend(props: { series: RadarSeries[]; active: number | null; pinned: number | null; onActive: (slot: number | null) => void; onPin: (slot: number | null) => void }) {
  return (
    <ul className="fa-radar__legend" aria-label="후보">
      {props.series.map((s) =>
        s.drawable ? (
          <li key={s.itemId}>
            <button
              type="button"
              className="fa-radar__key"
              aria-pressed={props.pinned === s.slot}
              data-slot={s.slot}
              onMouseEnter={() => props.onActive(s.slot)}
              onMouseLeave={() => props.onActive(null)}
              onFocus={() => props.onActive(s.slot)}
              onBlur={() => props.onActive(null)}
              onClick={() => props.onPin(props.pinned === s.slot ? null : s.slot)}
            >
              <i className="fa-radar__swatch" style={{ background: PALETTE[s.slot] }} aria-hidden="true" />
              {s.name}
            </button>
          </li>
        ) : (
          <li key={s.itemId} className="fa-radar__skip" data-item={s.itemId}>
            {s.name} · {s.naReason}
          </li>
        ),
      )}
    </ul>
  );
}

export function GradeRadar(props: GradeRadarProps) {
  const [active, setActive] = useState<number | null>(null); // hover or keyboard focus
  const [pinned, setPinned] = useState<number | null>(null); // touch: press to keep, press again to release
  const highlight = props.variant === 'compare' ? (active ?? pinned) : null;
  const option = useMemo(() => gradeRadarOption(props, highlight), [props, highlight]);

  if (props.hiddenReason === 'stage_b') {
    // DESIGN §2.5 (b): nothing drawn; the empty figure lets BI04 check that the radar is hidden.
    return <figure className="fa-chart" data-testid={props.testId} data-variant={props.variant} data-hidden="stage_b" hidden />;
  }

  const single = props.variant === 'single' ? props.series[0] : undefined;
  const singleNa = single !== undefined && !single.drawable;
  const [guide1, guide2] = radarGuide(props.cohortSize);

  return (
    <div className="fa-radar" data-variant={props.variant}>
      <ChartFrame
        meta={props.meta}
        ariaLabel={props.ariaLabel}
        testId={props.testId}
        legend={
          props.variant === 'compare' ? (
            <RadarLegend series={props.series} active={active} pinned={pinned} onActive={setActive} onPin={setPinned} />
          ) : undefined
        }
        table={<RadarTable series={props.series} />}
      >
        <div className="fa-radar__body">
          {singleNa ? (
            <p className="fa-radar__na" role="note">
              {single.naReason}
            </p>
          ) : (
            <EChart option={option} height={props.height ?? DEFAULT_HEIGHT} />
          )}
          <ul className="fa-radar__guide">
            <li>{guide1}</li>
            <li>{guide2}</li>
          </ul>
        </div>
      </ChartFrame>
    </div>
  );
}
