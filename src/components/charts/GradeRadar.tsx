// C6 GradeRadar — percentiles of the three sourcing-grade inputs (CHART_INTERFACE §4 C6, DESIGN §8.6, fe #72).
// 4-1 (single): one item in slot 0; an item with any N/A input is not drawn, its reason takes the chart's place.
// Compare: 2–4 candidates in chip order; the HTML legend highlights one on hover, keyboard focus or touch, and an
// item that cannot be drawn sits in the legend as grey `name · reason`.
// Draws the same at every V4 stage; `cohort.display` is not read.
// The table behind '표로 보기' carries the values and the BI04 data-* attributes (CHART_INTERFACE §6).

import { useEffect, useMemo, useRef, useState } from 'react';

import { RADAR_AXES, RADAR_AXIS_LABEL, RADAR_MARK_LABEL, RADAR_VALUE_LABEL, radarGuide } from './adapters';
import { ChartFrame } from './ChartFrame';
import { EChart } from './EChart';
import { formatPercentile, gradeRadarOption, radarValueText } from './options';
import { PALETTE } from './theme';
import type { GradeRadarProps, RadarAxisId, RadarSeries } from './types';

const DEFAULT_HEIGHT = 360; // 12/31 혜인: 280 → 360 (인텔·비교 모두 작아 보여서)

function RadarTable({ series, sel }: { series: RadarSeries[]; sel?: RadarAxisId | null | undefined }) {
  return (
    <table className="fa-table">
      <thead>
        <tr>
          <th scope="col">품목</th>
          {RADAR_AXES.map((axis) => (
            <th scope="col" key={axis} className={sel === axis ? 'is-sel' : undefined}>
              {/* 12/31 혜인: 축 이름과 값 이름이 같으면 한 번만 ('거래 성장률 백분위 (거래 성장률)' → '거래 성장률 백분위') */}
              {RADAR_AXIS_LABEL[axis]} 백분위{RADAR_VALUE_LABEL[axis] === RADAR_AXIS_LABEL[axis] ? '' : ` (${RADAR_VALUE_LABEL[axis]})`}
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
                className={sel === a.axis ? 'is-sel' : undefined}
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
  const on = props.active ?? props.pinned;
  return (
    <ul className={`fa-radar__legend${on !== null ? ' has-on' : ''}`} aria-label="후보">
      {props.series.map((s) =>
        s.drawable ? (
          <li key={s.itemId}>
            <button
              type="button"
              className={`fa-radar__key${on === s.slot ? ' is-on' : ''}`}
              style={{ ['--key-c' as string]: PALETTE[s.slot] }}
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
  const option = useMemo(() => {
    const o = gradeRadarOption(props, highlight);
    return props.noTooltip ? { ...o, tooltip: { show: false } } : o;
  }, [props, highlight]);

  // 12/31 혜인 (넛지): 후보 비교 레이더가 처음 화면에 들어오면 범례를 한 번씩 차례로 켜 보여 줘요.
  // '범례에 대면 그 품목만 색이 남는다'를 글 대신 움직임으로 알려요. 사용자가 손대면 바로 멈추고, 움직임 줄이기면 안 해요.
  const [preview, setPreview] = useState<number | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  useEffect(() => {
    if (props.variant !== 'compare') return;
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const el = wrap.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const slots = props.series.filter((s) => s.drawable).map((s) => s.slot);
    if (slots.length < 2) return;
    const timers: number[] = [];
    const io = new IntersectionObserver(
      (es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        io.disconnect();
        slots.forEach((slot, i) => timers.push(window.setTimeout(() => !touched.current && setPreview(slot), 500 + i * 900)));
        timers.push(window.setTimeout(() => setPreview(null), 500 + slots.length * 900));
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      timers.forEach((t) => clearTimeout(t));
    };
  }, [props.variant, props.series]);
  const stopPreview = () => {
    touched.current = true;
    setPreview(null);
  };
  const shownHighlight = highlight ?? (props.variant === 'compare' ? preview : null);
  const previewOption = useMemo(() => {
    if (shownHighlight === highlight) return option;
    const o = gradeRadarOption(props, shownHighlight);
    return props.noTooltip ? { ...o, tooltip: { show: false } } : o;
  }, [props, shownHighlight, highlight, option]);

  const single = props.variant === 'single' ? props.series[0] : undefined;
  const singleNa = single !== undefined && !single.drawable;
  const [guide1, guide2] = radarGuide(props.cohortSize);

  return (
    <div className="fa-radar" data-variant={props.variant} ref={wrap} onPointerEnter={stopPreview} onFocusCapture={stopPreview}>
      <ChartFrame
        meta={props.meta}
        ariaLabel={props.ariaLabel}
        testId={props.testId}
        table={props.noTable ? undefined : <RadarTable series={props.series} sel={props.selectedAxis} />}
        tableOpen={props.variant === 'compare'}
      >
        <div className={`fa-radar__body${props.variant === 'compare' ? ' fa-radar__body--side' : ''}`}>
          {/* 12/31 혜인: 후보 비교 범례는 그래프 왼쪽에 세로로 */}
          {props.variant === 'compare' && (
            <RadarLegend series={props.series} active={active ?? preview} pinned={pinned} onActive={setActive} onPin={setPinned} />
          )}
          {singleNa ? (
            <p className="fa-radar__na" role="note">
              {single.naReason}
            </p>
          ) : (
            <EChart
              option={previewOption}
              height={props.height ?? DEFAULT_HEIGHT}
              onClick={
                props.onAxis
                  ? (p) => {
                      if (p.componentType !== 'radar') return;
                      const hit = RADAR_AXES.find((a) => (p.name ?? '').includes(RADAR_AXIS_LABEL[a]));
                      if (hit) props.onAxis?.(hit);
                    }
                  : undefined
              }
            />
          )}
          {!props.noGuide && (
            <ul className="fa-radar__guide">
              <li>{guide1}</li>
              <li>{guide2}</li>
            </ul>
          )}
        </div>
        {props.below}
      </ChartFrame>
    </div>
  );
}
