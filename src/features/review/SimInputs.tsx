// 왼쪽 '내 가정' (fe #30): 판매가·매입가·예상 판매량·고정비, each with source and checked date folded below.
// Reference prices sit under their input as text only; they never fill an input (CLAUDE.md, PTS §11.2).
import type { ReactNode } from 'react';
import { INPUT_NAMES, type InputName, type Simulation } from '../../services/api/simulationTypes';
import type { Draft, DraftInput } from './useSimulation';
import { INPUT_LABEL, SOURCE_OPTIONS, pct, unitWord, wonK } from './labels';

const comma = (s: string) => (/^\d+$/.test(s) ? Number(s).toLocaleString('ko-KR') : s);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * DESIGN §14.5 `값이 없을 때` wording for a rejected input. The server message (BUSINESS_ANALYTICS §5.1) says which
 * rule failed: a checked date in the future, or a value that is not an integer in range.
 */
function errorText(k: InputName, serverMsg: string): string {
  if (serverMsg.includes('확인 날짜')) return '확인 날짜는 오늘까지만 넣을 수 있어요.';
  return k === 'fixed_cost' ? '0 이상의 정수를 넣어 주세요.' : '1 이상의 정수를 넣어 주세요.';
}

interface Props {
  draft: Draft;
  onChange: (k: InputName, patch: Partial<DraftInput>) => void;
  /** Last calculation, for the reference lines and the base unit; null before the first answer. */
  sim: Simulation | null;
  /** false while `sim` is an earlier answer (an input is being fixed): its input-to-K difference no longer applies. */
  current: boolean;
  /** Server messages for rejected inputs (422). */
  errors: Partial<Record<InputName, string>>;
  /** §5.7 `market_price` sentence for the KAMIS line, when the server sends it. */
  marketNote: string | null;
  picker: ReactNode;
  points: ReactNode;
}

export function SimInputs({ draft, onChange, sim, current, errors, marketNote, picker, points }: Props) {
  // No answer yet (e.g. the very first one was rejected): the unit is unknown, so no kg guess (fe #59, 수박 = 개).
  const u = sim ? unitWord(sim.base_unit) : null;
  const unitText = (k: InputName) => (k === 'quantity' ? (u ?? '') : k === 'fixed_cost' || !u ? '원' : `원/${u}`);

  return (
    <section className="sim-in" aria-label="내 가정">
      <div className="sim-pick-row">{picker}</div>
      {INPUT_NAMES.map((k) => {
        const d = draft[k];
        const err = errors[k];
        return (
          <div className={`sim-f${err ? ' err' : ''}`} key={k}>
            <label htmlFor={`in-${k}`}>
              {INPUT_LABEL[k]}
              {k === 'fixed_cost' && <i>선택</i>}
            </label>
            <div className="sim-box">
              <input
                id={`in-${k}`}
                inputMode="numeric"
                autoComplete="off"
                value={comma(d.value)}
                aria-invalid={!!err}
                aria-describedby={err ? `m-${k}` : undefined}
                onChange={(e) => onChange(k, { value: e.target.value.replace(/[,\s]/g, '') })}
              />
              <span>{unitText(k)}</span>
            </div>
            {err && (
              <p className="sim-msg" id={`m-${k}`}>
                {errorText(k, err)}
              </p>
            )}
            {k === 'selling_price' && <RetailLine sim={sim} />}
            {k === 'purchase_price' && <KamisLine sim={sim} unit={u ?? ''} note={marketNote} showDiff={current} />}
            <details className="sim-meta">
              <summary>
                {d.source} · {d.checkedOn ? `${d.checkedOn.slice(5).replace('-', '.')} 확인` : '확인 날짜 없음'}
              </summary>
              <div className="sim-srcrow">
                <select aria-label={`${INPUT_LABEL[k]} 출처`} value={d.source} onChange={(e) => onChange(k, { source: e.target.value })}>
                  {SOURCE_OPTIONS[k].map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
                <input
                  type="date"
                  aria-label={`${INPUT_LABEL[k]} 확인 날짜`}
                  max={today()}
                  value={d.checkedOn}
                  onChange={(e) => onChange(k, { checkedOn: e.target.value })}
                />
              </div>
            </details>
          </div>
        );
      })}
      {points}
    </section>
  );
}

/** KAMIS 도매가 K under 매입가 (§5.5): value, month, and how far the input is from it, all from the server. */
function KamisLine({ sim, unit, note, showDiff }: { sim: Simulation | null; unit: string; note: string | null; showDiff: boolean }) {
  if (!sim) return null;
  const k = sim.kamis_reference_price;
  if (k === null) return <p className="sim-ref">KAMIS 도매가 -</p>;
  const d = sim.kamis_diff_pct;
  const diff = d === null || !showDiff ? '' : d === 0 ? ', 입력값과 같음' : `, 입력값이 ${pct(Math.abs(d))} ${d < 0 ? '낮음' : '높음'}`;
  return (
    <p className="sim-ref">
      KAMIS 도매가 {wonK(k)}/{unit} ({sim.kamis_reference_ym}){diff}
      {note && <span className="sim-ref__note"> · {note}</span>}
    </p>
  );
}

/**
 * 판매가 참고값 (main issue #164) under 판매가. Wording is 이선진's to set (ROADMAP §3.1); this line is a placeholder.
 * Not served yet: the fields are absent until the data PR and API_SPEC §3.1, then null means "-" (no survey that month).
 */
function RetailLine({ sim }: { sim: Simulation | null }) {
  if (!sim) return null;
  if (!('kamis_retail_reference_price' in sim)) return <p className="sim-ref sim-ref--wait">KAMIS 소매가 참고 · 준비 중</p>;
  const p = sim.kamis_retail_reference_price;
  if (p === null || p === undefined) return <p className="sim-ref">KAMIS 소매가 참고 -</p>;
  const unit = sim.kamis_retail_reference_unit ?? '';
  // "kg" → 원/kg; KAMIS retail units ("1포기", "10개") → 원 (1포기).
  const per = unit === 'kg' ? '/kg' : unit ? ` (${unit})` : '';
  return (
    <p className="sim-ref">
      KAMIS 소매가 참고 {wonK(p)}
      {per}
      {sim.kamis_retail_reference_ym && ` (${sim.kamis_retail_reference_ym})`} · 판매가 칸은 직접 넣어요
    </p>
  );
}
