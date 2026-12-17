// C3 PriceIndexHeatmap — monthly price index, items × 24 months (CHART_INTERFACE §4 C3, DESIGN §8.4, §16.3).
// An HTML table, not a canvas: every cell has its own text for screen readers and data-* for BI04
// (16 items × 24 = 384 cells, 90 'na' cells hatched, compared with the mart).

import { DEFAULT_HEATMAP_BREAKS } from './adapters';
import { ChartFrame } from './ChartFrame';
import { formatIndex, monthHeader } from './display';
import { HeatLegend } from './HeatLegend';
import { PALETTE, heatStep } from './theme';
import type { HeatmapCell, PriceIndexHeatmapProps } from './types';

/** Cell text for the tooltip and screen readers: `YYYY-MM · 지수 n (100 = 평년)` or `YYYY-MM · {na_reason}`. */
export function heatCellText(cell: HeatmapCell): string {
  return cell.status === 'na' || cell.indexPct === null
    ? `${cell.ym} · ${cell.naReason ?? '가격 조사 없음'}`
    : `${cell.ym} · 지수 ${formatIndex(cell.indexPct)} (100 = 평년)`;
}

/** CSS class of a cell: step 0–4, or hatched when there is no value (never white, never 0). */
export function heatCellClass(cell: HeatmapCell, breaks: readonly [number, number, number, number]): string {
  return cell.status === 'na' || cell.indexPct === null ? 'fa-hm-na' : `fa-hm-${heatStep(cell.indexPct, breaks)}`;
}

/**
 * How to read the hatched months. The page shows it behind the ⓘ next to the chart title (DESIGN §6, data #81 A안,
 * fe #39); the chart does not draw it. The legend keeps '빗금 = 가격 조사 없음 (KAMIS)' because that is a source note.
 */
export const HEATMAP_NOTE =
  "가격 조사가 없는 달은 KAMIS 기준이에요. 브리핑 '제철' 배지는 도매시장 출하 물량 기준이라 둘이 다를 수 있어요(예: 수박).";

export function PriceIndexHeatmap(props: PriceIndexHeatmapProps) {
  const breaks = props.breaks ?? DEFAULT_HEATMAP_BREAKS;
  const yms = props.rows[0]?.cells.map((c) => c.ym) ?? [];
  return (
    <ChartFrame
      meta={props.meta}
      ariaLabel={props.ariaLabel}
      testId={props.testId}
      evidence={props.evidence}
      legend={<HeatLegend breaks={breaks} />}
    >
      <div className="fa-scroll">
        <table className="fa-heatmap">
          <caption className="fa-sr">{props.ariaLabel}</caption>
          <thead>
            <tr>
              <th scope="col" className="fa-heatmap__name">
                <span className="fa-sr">품목</span>
              </th>
              {yms.map((ym, i) => (
                <th scope="col" key={ym} className="fa-heatmap__month">
                  {monthHeader(ym, i === 0 ? null : yms[i - 1]!)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.rows.map((row) => (
              <tr key={row.itemId}>
                <th scope="row" className="fa-heatmap__name">
                  <i className="fa-dot" style={{ background: PALETTE[row.slot] }} aria-hidden="true" />
                  {row.name}
                </th>
                {row.cells.map((cell) => {
                  const text = heatCellText(cell);
                  return (
                    <td
                      key={cell.ym}
                      className={`fa-heatmap__cell ${heatCellClass(cell, breaks)}`}
                      title={text}
                      data-item={row.itemId}
                      data-ym={cell.ym}
                      data-status={cell.status}
                      data-value={cell.indexPct ?? ''}
                    >
                      <span className="fa-sr">{text}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartFrame>
  );
}
