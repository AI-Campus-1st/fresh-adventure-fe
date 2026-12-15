// Table view of line series (C1, C2): one row per month, one column per series. Each value cell carries data-*
// attributes with the drawn value, so e2e checks can compare the screen with the marts (BI04, CHART_INTERFACE §6).

import { NO_DATA_LABEL } from './adapters';
import { formatValue } from './display';
import type { LineInput } from './options';
import type { Series } from './types';

export interface SeriesTableProps {
  series: Series[];
  unitLabel: string;
  /** Extra text for a value cell (C2 '조사 n일' from priceDays). */
  extra?: LineInput['extra'];
}

export function SeriesTable({ series, unitLabel, extra }: SeriesTableProps) {
  const yms = series[0]?.points.map((p) => p.ym) ?? [];
  return (
    <table className="fa-table">
      <thead>
        <tr>
          <th scope="col">월</th>
          {series.map((s) => (
            <th scope="col" key={s.name}>
              {s.name} ({unitLabel})
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {yms.map((ym, i) => (
          <tr key={ym}>
            <th scope="row">{ym}</th>
            {series.map((s) => {
              const p = s.points[i]!;
              const notes = [p.note ?? null, extra?.(s, i) ?? null].filter((n): n is string => Boolean(n));
              return (
                <td
                  key={s.name}
                  data-item={s.itemId}
                  data-series={s.name}
                  data-ym={p.ym}
                  data-status={p.status}
                  data-value={p.value ?? ''}
                  data-filled-from={p.filledFrom}
                >
                  {p.value === null ? <span className="fa-missing">{NO_DATA_LABEL}</span> : formatValue(p.value, unitLabel)}
                  {notes.length > 0 && <span className="fa-table__note"> · {notes.join(' · ')}</span>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
