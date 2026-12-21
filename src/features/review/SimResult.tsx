// 오른쪽 결과 (fe #30, DESIGN §14.5): ① 결론 한 문장 ② 막대 하나 (발주 → 비용 항목 → 이익, 손익분기 표시)
// ③ 지표 4개 ④ 매입가가 달라지면. Every number is the server's; the bar only places them (CLAUDE.md).
import { InfoTitle } from '../../components/common/InfoTitle';
import type { NoteKey, Scenario, Simulation } from '../../services/api/simulationTypes';
import { num, pct, unitWord, won } from './labels';
import { ResultMole } from './ReviewMole';

/**
 * Costs drawn on the bar after the order amount. Today only 고정비 (F). A cost the team adds later (for example
 * 판매수수료, proposed 12/21, not decided) becomes one more entry here with its own colour; no other part changes.
 */
interface CostPart {
  key: string;
  label: string;
  /** null: not entered, shown as 미반영 and not drawn. */
  amount: number | null;
}

function costParts(s: Simulation): CostPart[] {
  const f = s.assumptions.fixed_cost.value;
  return [{ key: 'fixed', label: '고정비', amount: s.fixed_cost_entered && typeof f === 'number' ? f : null }];
}

const note = (s: Simulation, key: NoteKey) => s.notes.find((n) => n.key === key)?.text ?? null;

/**
 * 결과 카드 (fe #61 이선진 시안, 12/21 혜인 확정): "양파 500kg을 모두 팔면 / 400,000원 남아요" with the mole on the right,
 * green when it pays, pink when it does not. The amount is the server's `profit`; the line under it is the server's
 * break-even quantity. Nothing is divided here (no per-kg amount), so every number stays the server's.
 */
export function SimHead({ sim, itemName = null }: { sim: Simulation; itemName?: string | null }) {
  const u = unitWord(sim.base_unit);
  const obj = u === '개' ? '개를' : 'kg을';
  const q = sim.assumptions.quantity.value;
  const qty = typeof q === 'number' ? q : null;
  const whole = note(sim, 'whole');
  if (sim.profit === null || sim.break_even_qty === null || qty === null)
    return whole ? <p className="sim-whole">{whole}</p> : null;
  const loss = sim.profit < 0;
  const word = loss ? '손해예요' : '남아요';
  const sub = loss
    ? `비용을 회수하려면 ${num(sim.break_even_qty)}${obj} 팔아야 해요`
    : `${num(qty)}${u} 중 ${num(sim.break_even_qty)}${obj} 팔면 비용을 회수해요`;
  const amount = (
    <>
      <span className="sim-hero__num">{won(Math.abs(sim.profit))}</span> {word}
    </>
  );
  // DESIGN §14.5 ①: the §5.7 whole-result sentence is the one note folded behind ⓘ; `MD 가정 계산` always shows.
  return (
    <div className={`sim-head sim-hero ${loss ? 'loss' : 'gain'}`}>
      <p className="sim-hero__lead">
        {itemName ? `${itemName} ` : ''}
        {num(qty)}
        {obj} 모두 팔면
        <span className="sim-label">MD 가정 계산</span>
      </p>
      {whole ? (
        <InfoTitle as="h2" className="say" label="계산 설명" title={amount} info={whole} />
      ) : (
        <h2 className="say">{amount}</h2>
      )}
      <p className="sim-hero__sub">{sub}</p>
      <ResultMole loss={loss} />
    </div>
  );
}

export function SimResult({ sim }: { sim: Simulation }) {
  const u = unitWord(sim.base_unit);
  const { revenue, order_amount: order, profit, break_even_rate_pct: beRatePct, break_even_qty: beQty } = sim;
  if (revenue === null || order === null || profit === null || beRatePct === null || beQty === null) return null;

  const loss = profit < 0;
  const beRate = beRatePct / 100;
  const parts = costParts(sim);
  const cr = sim.cost_range;
  const rows: Array<[string, Scenario, boolean]> =
    cr?.status === 'available' && cr.low && cr.high
      ? [
          ['낮을 때', cr.low, false],
          [
            '입력값',
            {
              purchase_price: Number(sim.assumptions.purchase_price.value),
              margin_pct: sim.margin_pct ?? 0,
              break_even_qty: beQty,
              break_even_rate_pct: beRatePct,
            },
            true,
          ],
          ['높을 때', cr.high, false],
        ]
      : [];

  // Bar geometry: shares of the expected revenue (100% = selling all Q). Drawing only, not a result.
  const max = Math.max(1, beRate, ...rows.map(([, s]) => s.break_even_rate_pct / 100));
  const w = (x: number) => `${((x / max) * 100).toFixed(3)}%`;
  let at = order / revenue;
  const segs = parts
    .filter((p) => p.amount !== null && p.amount > 0)
    .map((p) => {
      const width = (p.amount as number) / revenue;
      const seg = { key: p.key, left: at, width };
      at += width;
      return seg;
    });
  const bePos = (beRate / max) * 100;
  const right = bePos > 55;
  const showFull = loss ? max >= 1.5 : bePos < 80;
  const totalCost = order + parts.reduce((s, p) => s + (p.amount ?? 0), 0);

  return (
    <div className="sim-res">
      <div className="sim-barwrap">
        <div className="sim-amts">
          <Amt label="예상 매출" value={won(revenue)} />
          <Amt label="참고 초도 발주 금액" value={won(order)} sw="order" />
          {parts.map((p) => (
            <Amt key={p.key} label={p.label} value={p.amount === null ? '미반영' : won(p.amount)} sw={p.key} />
          ))}
          <Amt label={loss ? '예상 손해' : '예상 이익'} value={won(profit)} sw={loss ? 'loss' : 'profit'} neg={loss} />
        </div>
        <div
          className="sim-bar"
          role="img"
          aria-label={`예상 매출 ${won(revenue)} 중 비용 ${won(totalCost)}, 손익분기 판매율 ${pct(beRatePct)}`}
        >
          <div className="sim-seg order" style={{ left: 0, width: w(order / revenue) }} />
          {segs.map((s) => (
            <div key={s.key} className={`sim-seg ${s.key}`} style={{ left: w(s.left), width: w(s.width) }} />
          ))}
          {loss ? (
            <>
              <div className="sim-seg loss" style={{ left: w(1), width: w(beRate - 1) }} />
              <div className="sim-end" style={{ left: w(1) }} />
            </>
          ) : (
            beRate < 1 && <div className="sim-seg profit" style={{ left: w(beRate), width: w(1 - beRate) }} />
          )}
        </div>
        <div className="sim-ax">
          <span className={`sim-mk${right ? ' r' : ''}`} style={{ left: `${bePos.toFixed(3)}%` }}>
            손익분기 {num(beQty)}
            {u}
          </span>
          {showFull && typeof sim.assumptions.quantity.value === 'number' && (
            <span className="sim-full" style={{ left: w(1) }}>
              전량 판매 {num(sim.assumptions.quantity.value)}
              {u}
            </span>
          )}
        </div>
      </div>

      <div className="sim-kpis">
        <Kpi label="마진율" value={sim.margin_pct === null ? '-' : pct(sim.margin_pct)} neg={(sim.margin_pct ?? 0) <= 0} note={note(sim, 'margin')} />
        <Kpi label="투자 수익률" value={sim.roi_pct === null ? '-' : pct(sim.roi_pct)} neg={loss} />
        <Kpi label="손익분기 판매량" value={`${num(beQty)}${u}`} />
        <Kpi label="손익분기 판매율" value={pct(beRatePct)} neg={loss} />
      </div>

      {cr && (
        <div className="sim-var">
          <div className="sim-vh">
            <h2>매입가가 달라지면 손익분기는</h2>
            <span className="small">최근 24개월 도매가 변동 폭 적용</span>
          </div>
          {cr.status === 'na' ? (
            <p className="sim-na">{cr.na_reason}</p>
          ) : (
            rows.map(([t, s, me]) => (
              <div className={`sim-vrow${me ? ' me' : ''}`} key={t}>
                <p>
                  <span>{t}</span>
                  <b>
                    {num(s.purchase_price)}원/{u}
                  </b>
                  <span>
                    마진율 {pct(s.margin_pct)} {note(sim, 'margin') && <small className="sim-note">{note(sim, 'margin')}</small>} ·{' '}
                    {num(s.break_even_qty)}
                    {u} ({pct(s.break_even_rate_pct)})
                  </span>
                </p>
                <div className="sim-tr">
                  <i style={{ width: w(Math.min(s.break_even_rate_pct / 100, max)) }} />
                  {s.break_even_rate_pct > 100 && <em style={{ left: w(1) }} />}
                </div>
              </div>
            ))
          )}
          {(note(sim, 'cost_range') || (cr.caution && cr.caution_reason)) && (
            <p className="sim-foot">
              {note(sim, 'cost_range')}
              {cr.caution && cr.caution_reason && <b> {cr.caution_reason}</b>}
            </p>
          )}
        </div>
      )}

      <SimFoot sim={sim} />
    </div>
  );
}

/** §5.7 sentences that belong under the result, each with the values it explains (fe #30 placement). */
function SimFoot({ sim }: { sim: Simulation }) {
  const allSold = note(sim, 'all_sold');
  const notIncluded = note(sim, 'not_included');
  const breakEven = note(sim, 'break_even');
  const order = note(sim, 'order');
  if (!allSold && !notIncluded && !breakEven && !order) return null;
  return (
    <p className="sim-foot sim-foot--end">
      {(allSold || notIncluded) && <>매출·이익·투자 수익률: {[allSold, notIncluded].filter(Boolean).join(', ')}</>}
      {breakEven && (
        <>
          <br />
          손익분기: {breakEven}
        </>
      )}
      {order && <> 참고 초도 발주: {order}</>}
    </p>
  );
}

function Amt({ label, value, sw, neg }: { label: string; value: string; sw?: string; neg?: boolean }) {
  return (
    <div>
      <span>
        {sw && <i className={`sim-sw ${sw}`} />}
        {label}
      </span>
      <b className={neg ? 'neg' : undefined}>{value}</b>
    </div>
  );
}

function Kpi({ label, value, neg, note: n }: { label: string; value: string; neg?: boolean; note?: string | null }) {
  return (
    <div>
      <span>
        {label}
        {n && <small className="sim-note"> {n}</small>}
      </span>
      <b className={neg ? 'neg' : undefined}>{value}</b>
    </div>
  );
}
