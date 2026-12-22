// C6 GradeRadar — the three SG01 input percentiles of 1–4 items (fe #72). It reads no grade and no score, so it
// can be shown while grades are withheld (main #159 §6). Values are the grade API's as is: the axes are
// `components[].percentile`, the table adds the raw value, period and evidence. N/A items are listed with their
// reason and not drawn; when no item can be drawn the chart is replaced by the reasons.

import { useMemo } from 'react';

import { isRadarDrawn, PARTIAL_EVIDENCE_LABEL, RADAR_AXIS_LABEL, RADAR_AXIS_ORDER } from './adapters';
import { ChartFrame } from './ChartFrame';
import { EChart } from './EChart';
import { gradeRadarOption, radarScoreText, radarValueText } from './options';
import { PALETTE } from './theme';
import type { GradeRadarAxis, GradeRadarProps } from './types';

const FLAG_TEXT: Record<NonNullable<GradeRadarAxis['flag']>, string> = {
  partial_evidence: PARTIAL_EVIDENCE_LABEL,
  caution: '주의',
};

export function GradeRadar(props: GradeRadarProps) {
  const option = useMemo(() => gradeRadarOption(props), [props]);
  const drawn = props.series.filter(isRadarDrawn);
  const missing = props.series.filter((s) => !isRadarDrawn(s));
  const height = props.height ?? 280;

  const legend = (
    <ul className="fa-radar__legend">
      {props.series.map((s) => (
        <li key={s.itemId} data-item={s.itemId} data-drawn={isRadarDrawn(s)}>
          <i className="fa-dot" style={{ background: PALETTE[s.slot] }} aria-hidden="true" />
          {s.name}
          {!isRadarDrawn(s) && (
            <span className="fa-missing">
              {' '}
              <span className="fa-na-badge">N/A</span> {s.naReason ?? '입력 지표가 모두 있지 않아요'}
            </span>
          )}
        </li>
      ))}
    </ul>
  );

  const table = (
    <table className="fa-table">
      <thead>
        <tr>
          <th scope="col">지표</th>
          {props.series.map((s) => (
            <th key={s.itemId} scope="col">
              {s.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {RADAR_AXIS_ORDER.map((id) => (
          <tr key={id}>
            <th scope="row">{RADAR_AXIS_LABEL[id]}</th>
            {props.series.map((s) => {
              const a = s.axes.find((x) => x.inputId === id)!;
              return (
                <td
                  key={s.itemId}
                  data-item={s.itemId}
                  data-input={id}
                  data-score={a.score ?? ''}
                  data-value={a.value ?? ''}
                  data-evidence={a.evidence ?? ''}
                >
                  점수 {radarScoreText(a.score)} · {radarValueText(a)}
                  {a.period && (
                    <span className="fa-table__note">
                      {' '}
                      ({a.period.from} ~ {a.period.to})
                    </span>
                  )}
                  {a.flag && <span className="fa-table__note"> · {FLAG_TEXT[a.flag]}</span>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <div className="fa-radar" data-drawn={drawn.length} data-missing={missing.length}>
      <ChartFrame
        meta={props.meta}
        ariaLabel={props.ariaLabel}
        testId={props.testId}
        footnotes={props.footnotes}
        legend={legend}
        table={drawn.length > 0 ? table : undefined}
      >
        {drawn.length > 0 ? (
          <EChart option={option} height={height} />
        ) : (
          <div className="fa-chart__na" role="note">
            <span className="fa-na-badge">N/A</span>
            <span className="fa-chart__na-reason">레이더를 그릴 수 있는 품목이 없어요</span>
          </div>
        )}
      </ChartFrame>
    </div>
  );
}
