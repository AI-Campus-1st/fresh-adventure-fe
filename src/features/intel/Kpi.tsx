// KPI board (DESIGN v0.7 §6 KPI 보드): cells split by 1px lines, label above, big number, footnote below.
import type { ReactNode } from 'react';

export interface KpiCell {
  label: string;
  /** Value text, or null when the API has no value (status 'na'). */
  value: string | null;
  naReason?: string | null;
  foot?: ReactNode;
}

export function KpiBoard({ cells }: { cells: KpiCell[] }) {
  return (
    <dl className="kpi-board" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
      {cells.map((c) => (
        <div className="kpi" key={c.label}>
          <dt>{c.label}</dt>
          <dd>
            {c.value === null ? (
              <span className="kpi__na">
                <span className="na-badge">N/A</span>
                {c.naReason && <span className="kpi__na-reason">{c.naReason}</span>}
              </span>
            ) : (
              <b className="kpi__value">{c.value}</b>
            )}
            {c.foot && <span className="kpi__foot">{c.foot}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
