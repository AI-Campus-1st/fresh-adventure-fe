// Shared frame for every chart (CHART_INTERFACE §5, DESIGN §7, §10): the evidence state, the drawing, missing-month
// footnotes, the caption `출처 · 기간 · 기준일`, API notes, and a table with the same values.
// Boxes outside the chart (warn, [근거 보기]) belong to the page (CHART_INTERFACE §1).

import type { ReactNode } from 'react';

import { captionText, evidenceView } from './display';
import type { ChartSourceMeta, EvidenceBadge } from './types';

export interface ChartFrameProps {
  meta: ChartSourceMeta;
  ariaLabel: string;
  testId?: string | undefined;
  evidence?: EvidenceBadge | undefined;
  /** Extra caption parts after the source line (e.g. C4 per-bar '근거 일부'). */
  captionExtra?: string[] | undefined;
  footnotes?: string[] | undefined;
  legend?: ReactNode;
  /** Same values as a table, behind '표로 보기' (DESIGN §10). Left out when the chart is replaced by N/A. */
  table?: ReactNode;
  /** 12/31: 표를 접지 않고 늘 보여 줘요 ('표로 보기' 토글 없음, 후보 비교 레이더). */
  tableOpen?: boolean | undefined;
  /** Leave out the caption and API notes (the page shows them once for a stack of charts, e.g. report season bands). */
  hideCaption?: boolean | undefined;
  children: ReactNode;
}

export function ChartFrame(props: ChartFrameProps) {
  const view = evidenceView(props.evidence);
  const drawn = view.kind === 'chart' || view.kind === 'partial';
  const caption = [captionText(props.meta), ...(view.kind === 'partial' ? [view.text] : []), ...(props.captionExtra ?? [])];

  return (
    <figure className="fa-chart" data-testid={props.testId} data-evidence={view.kind} aria-label={props.ariaLabel}>
      {view.kind === 'insufficient' && (
        <div className="fa-chart__na" role="note">
          <span className="fa-na-badge">N/A</span>
          {view.reason && <span className="fa-chart__na-reason">{view.reason}</span>}
        </div>
      )}
      {view.kind === 'not_applicable' && (
        <div className="fa-chart__na fa-chart__na--normal" role="note">
          해당 없음{view.reason && <span className="fa-chart__na-reason"> · {view.reason}</span>}
        </div>
      )}
      {drawn && props.children}
      {drawn && props.legend}
      {drawn && props.footnotes && props.footnotes.length > 0 && (
        <ul className="fa-chart__footnotes">
          {props.footnotes.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
      {!props.hideCaption && <figcaption className="fa-chart__caption">{caption.join(' · ')}</figcaption>}
      {!props.hideCaption &&
        props.meta.notes?.map((n) => (
          <p key={n} className="fa-chart__note">
            {n}
          </p>
        ))}
      {drawn && props.table && props.tableOpen && <div className="fa-chart__table fa-chart__table--open">{props.table}</div>}
      {drawn && props.table && !props.tableOpen && (
        <details className="fa-chart__table">
          <summary>표로 보기</summary>
          {props.table}
        </details>
      )}
    </figure>
  );
}
