// 근거 문서: DQ01 evidence status per indicator (GET /v1/items/{id}/evidence), as delivered.
import type { EvidenceRowFull } from '../../services/api/intelTypes';
import { EVIDENCE_LABEL, INDICATOR_LABEL, period } from './format';

/** Note as delivered; the N/A reason is added only when the note does not already contain it. */
function memo(r: EvidenceRowFull): string {
  return r.na_reason && !r.evidence_note.includes(r.na_reason) ? `${r.evidence_note} · ${r.na_reason}` : r.evidence_note;
}

export function EvidenceTable({ rows }: { rows: EvidenceRowFull[] }) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">지표</th>
            <th scope="col">자료 충실도</th>
            <th scope="col" className="num">
              커버리지
            </th>
            <th scope="col">기간</th>
            <th scope="col">메모</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.indicator_id} data-indicator={r.indicator_id} data-status={r.evidence_status}>
              <th scope="row">{INDICATOR_LABEL[r.indicator_id] ?? r.indicator_id}</th>
              <td>
                <span className={`ev ev--${r.evidence_status}`}>{EVIDENCE_LABEL[r.evidence_status]}</span>
              </td>
              <td className="num">
                {r.coverage_pct === null ? '—' : `${r.coverage_observed}/${r.coverage_expected} (${r.coverage_pct}%)`}
              </td>
              <td className="nowrap">{period(r.period_from, r.period_to) || '—'}</td>
              <td className="small">{memo(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
