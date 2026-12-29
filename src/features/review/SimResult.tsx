// 오른쪽 결과 (fe #61 이선진 시안, 12/21 혜인 확정; DESIGN §14.5): ① 결과 카드 ② 얼마에 팔아야 남을까? (손해 안 보는 가격과
// 내 판매가) ③ 1kg 막대 (판매가가 매입·수수료·배송·포장·고정비·이익 중 어디에 쓰이는지) ④ 지표 4개 ⑤ 매입가가 달라지면.
// Every number is the server's (BUSINESS_ANALYTICS v0.14 §5.8); the bars and the price line only place them (CLAUDE.md).
import { InfoTitle } from '../../components/common/InfoTitle';
import type { NoteKey, Scenario, Simulation, UnitBreakdown } from '../../services/api/simulationTypes';
import { num, pct, unitWord, won } from './labels';
import { ResultMole } from './ReviewMole';

const note = (s: Simulation, key: NoteKey) => s.notes.find((n) => n.key === key)?.text ?? null;
const numVal = (v: number | string | null) => (typeof v === 'number' ? v : null);

/**
 * 결과 카드 (fe #61 이선진 시안, 12/21 혜인 확정): "양파 500kg을 모두 팔면 / 400,000원 남아요" with the mole on the right,
 * green when it pays, pink when it does not. The amount is the server's `profit`; the line under it is the server's
 * break-even quantity, or "팔수록 손해" when one unit sold brings in nothing (`break_even_qty` null, §5.9 C6). Nothing is
 * divided here, so every number stays the server's.
 */
export function SimHead({ sim, itemName = null }: { sim: Simulation; itemName?: string | null }) {
  const u = unitWord(sim.base_unit);
  const obj = u === '개' ? '개를' : 'kg을';
  const q = sim.assumptions.quantity.value;
  const qty = typeof q === 'number' ? q : null;
  const whole = note(sim, 'whole');
  if (sim.profit === null || qty === null) return whole ? <p className="sim-whole">{whole}</p> : null;
  const loss = sim.profit < 0;
  const word = loss ? '손해예요' : '남아요';
  const be = sim.break_even_qty;
  const sub =
    be === null
      ? '팔수록 손해라 비용을 회수할 수 없어요'
      : loss
        ? `비용을 회수하려면 ${num(be)}${obj} 팔아야 해요`
        : `${num(qty)}${u} 중 ${num(be)}${obj} 팔면 비용을 회수해요`;
  const deliveryMissing = note(sim, 'delivery_missing');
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
      {deliveryMissing && <p className="sim-hero__miss">{deliveryMissing}</p>}
      <ResultMole loss={loss} />
    </div>
  );
}

/** `promo`: the answer is for 행사가 sent in place of 판매가 (DESIGN §14.5 `행사가`), so the price line names it 행사가. */
export function SimResult({ sim, promo = false }: { sim: Simulation; promo?: boolean }) {
  const { revenue, profit } = sim;
  if (revenue === null || profit === null) return null;
  const loss = profit < 0;
  const u = unitWord(sim.base_unit);
  const beQty = sim.break_even_qty;
  const beRate = sim.break_even_rate_pct;

  return (
    <div className="sim-res">
      <PriceLine sim={sim} word={promo ? '행사가' : '내 판매가'} />
      {sim.unit_breakdown && <UnitBar sim={sim} b={sim.unit_breakdown} />}

      <div className="sim-kpis">
        <div>
          <InfoTitle
            as="h3"
            className="sim-kpi__t"
            label="고정비 반영 전 값 보기"
            title={
              <>
                마진율{note(sim, 'net_margin') && <small className="sim-note"> {note(sim, 'net_margin')}</small>}
              </>
            }
            info={
              <>
                {note(sim, 'margin') ?? '고정비 반영 전'} {sim.margin_pct === null ? '-' : pct(sim.margin_pct)}
              </>
            }
          />
          <b className={(sim.net_margin_pct ?? 0) < 0 ? 'neg' : undefined}>
            {sim.net_margin_pct === null ? '-' : pct(sim.net_margin_pct)}
          </b>
        </div>
        <Kpi label="투자 수익률" value={sim.roi_pct === null ? '-' : pct(sim.roi_pct)} neg={loss} />
        <Kpi label="손익분기 판매량" value={beQty === null ? '-' : `${num(beQty)}${u}`} sub={beQty === null ? '회수할 수 없어요' : null} />
        <Kpi label="손익분기 판매율" value={beRate === null ? '-' : pct(beRate)} neg={beRate !== null && beRate > 100} />
      </div>

      <CostRangeRows sim={sim} />
      <SimFoot sim={sim} />
    </div>
  );
}

/**
 * ② 얼마에 팔아야 남을까? (fe #61, 12/21 혜인 결정): 손해 안 보는 가격 (`break_even_price`, whole KRW rounded up by the
 * server) and 내 판매가 on one line; left of the break-even price is 손해, right is 남음. Positions are drawing only.
 * No difference is computed: the sentence only says which side the selling price is on.
 */
function PriceLine({ sim, word }: { sim: Simulation; word: string }) {
  const bep = sim.break_even_price;
  const p = numVal(sim.assumptions.selling_price.value);
  if (bep === null || p === null) return null;
  const u = unitWord(sim.base_unit);
  const lo0 = Math.min(p, bep);
  const hi0 = Math.max(p, bep);
  const span = Math.max(hi0 - lo0, hi0 * 0.1, 1);
  const lo = lo0 - span / 2;
  const hi = hi0 + span / 2;
  const pos = (x: number) => `${(((x - lo) / (hi - lo)) * 100).toFixed(2)}%`;
  const say = p > bep ? '보다 높아요' : p < bep ? '보다 낮아요' : '과 같아요';
  const allSold = note(sim, 'break_even_price');
  return (
    <section className="sim-price" aria-label="얼마에 팔아야 남을까?">
      <h2>얼마에 팔아야 남을까?</h2>
      <p className="sim-price__say">
        {word}가 손해 안 보는 가격{say}.
        {allSold && <span className="sim-note"> {allSold}</span>}
      </p>
      <div className="sim-pline" role="img" aria-label={`손해 안 보는 가격 ${won(bep)}/${u}, ${word} ${won(p)}/${u}`}>
        <div className="sim-pline__track" />
        <div className="sim-pline__gain" style={{ left: pos(bep) }} />
        <span className="sim-pline__side loss">손해</span>
        <span className="sim-pline__side gain">남음</span>
        <div className="sim-pline__be" style={{ left: pos(bep) }} />
        <span className="sim-pline__beLabel" style={{ left: pos(bep) }}>
          손해 안 보는 가격 <b>{won(bep)}</b>
        </span>
        <div className="sim-pline__me" style={{ left: pos(p) }} />
        <span className="sim-pline__meLabel" style={{ left: pos(p) }}>
          {word} {won(p)}
        </span>
      </div>
    </section>
  );
}

interface Part {
  key: 'purchase' | 'commission' | 'delivery' | 'fixed';
  label: string;
  amount: number;
  /** The cost is not in the calculation (its input is empty): shown as 미반영, not drawn. */
  missing: boolean;
}

/**
 * ③ 1kg 막대: one base unit's selling price split by the server (`unit_breakdown`) into 매입가 → 수수료 → 배송·포장비 →
 * 고정비 → 남는 돈. In a loss the costs fill the bar and the part the price does not cover is hatched red. Widths are
 * drawing only; amounts are the server's whole-KRW values (their total can differ from the price by 1원).
 */
function UnitBar({ sim, b }: { sim: Simulation; b: UnitBreakdown }) {
  const u = unitWord(sim.base_unit);
  const a = sim.assumptions;
  const p = numVal(a.selling_price.value);
  const parts: Part[] = [
    { key: 'purchase', label: '매입가', amount: b.purchase, missing: false },
    { key: 'commission', label: '수수료', amount: b.commission, missing: a.commission_pct.value === null },
    {
      key: 'delivery',
      label: '배송·포장비',
      amount: b.delivery,
      missing: a.units_per_box.value === null || (a.shipping_cost.value === null && a.packaging_cost.value === null),
    },
    { key: 'fixed', label: '고정비', amount: b.fixed, missing: !sim.fixed_cost_entered },
  ];
  const loss = b.profit < 0;
  const costs = parts.reduce((t, x) => t + Math.max(0, x.amount), 0);
  const total = Math.max(1, loss ? costs : costs + b.profit);
  const w = (x: number) => `${((Math.max(0, x) / total) * 100).toFixed(3)}%`;
  const one = u === '개' ? '1개를' : '1kg을';
  return (
    <section className="sim-unit" aria-label="1단위 판매가 나눔">
      <h2>
        {one} {p === null ? '' : `${won(p)}에 `}팔면 어디에 쓰일까?
      </h2>
      <div
        className="sim-ubar"
        role="img"
        aria-label={`${parts.map((x) => `${x.label} ${x.missing ? '미반영' : won(x.amount)}`).join(', ')}, ${loss ? '모자라는 돈' : '남는 돈'} ${won(Math.abs(b.profit))}`}
      >
        {parts.map((x) => (
          <div key={x.key} className={`sim-useg ${x.key}`} style={{ width: w(x.amount) }} />
        ))}
        {!loss && <div className="sim-useg profit" style={{ width: w(b.profit) }} />}
        {loss && <div className="sim-ushort" style={{ width: w(-b.profit) }} />}
      </div>
      <div className="sim-ulegend">
        {parts.map((x) => (
          <div key={x.key}>
            <span>
              <i className={`sim-sw ${x.key}`} />
              {x.label}
            </span>
            <b>{x.missing ? '미반영' : won(x.amount)}</b>
          </div>
        ))}
        <div>
          <span>
            <i className={`sim-sw ${loss ? 'loss' : 'profit'}`} />
            {loss ? '모자라는 돈' : '남는 돈'}
          </span>
          <b className={loss ? 'neg' : 'pos'}>{won(Math.abs(b.profit))}</b>
        </div>
      </div>
    </section>
  );
}

/** ⑤ 매입가가 달라지면 (§5.6): low, entered, and high purchase prices with the server's margin and break-even. */
function CostRangeRows({ sim }: { sim: Simulation }) {
  const cr = sim.cost_range;
  if (!cr) return null;
  const u = unitWord(sim.base_unit);
  const c = numVal(sim.assumptions.purchase_price.value);
  const me: Scenario | null =
    c === null || sim.margin_pct === null || sim.net_margin_pct === null
      ? null
      : {
          purchase_price: c,
          margin_pct: sim.margin_pct,
          net_margin_pct: sim.net_margin_pct,
          break_even_qty: sim.break_even_qty,
          break_even_rate_pct: sim.break_even_rate_pct,
        };
  const rows: Array<[string, Scenario, boolean]> =
    cr.status === 'available' && cr.low && cr.high && me
      ? [
          ['낮을 때', cr.low, false],
          ['입력값', me, true],
          ['높을 때', cr.high, false],
        ]
      : [];
  // One scale for the three bars: the longest break-even rate, at least 100% (selling all).
  const max = Math.max(1, ...rows.map(([, s]) => (s.break_even_rate_pct ?? 0) / 100));
  const w = (x: number) => `${((x / max) * 100).toFixed(3)}%`;
  const netNote = note(sim, 'net_margin');
  return (
    <div className="sim-var">
      <div className="sim-vh">
        <h2>매입가가 달라지면 손익분기는</h2>
        <span className="small">최근 24개월 도매가 변동 폭 적용</span>
      </div>
      {cr.status === 'na' ? (
        <p className="sim-na">{cr.na_reason}</p>
      ) : (
        rows.map(([t, s, mine]) => (
          <div className={`sim-vrow${mine ? ' me' : ''}`} key={t}>
            <p>
              <span>{t}</span>
              <b>
                {num(s.purchase_price)}원/{u}
              </b>
              <span>
                마진율 {pct(s.net_margin_pct)} {netNote && <small className="sim-note">{netNote}</small>} ·{' '}
                {s.break_even_qty === null || s.break_even_rate_pct === null
                  ? '팔수록 손해라 회수할 수 없어요'
                  : `${num(s.break_even_qty)}${u} (${pct(s.break_even_rate_pct)})`}
              </span>
            </p>
            <div className="sim-tr">
              {s.break_even_rate_pct === null ? (
                <i className="none" style={{ width: '100%' }} />
              ) : (
                <>
                  <i style={{ width: w(Math.min(s.break_even_rate_pct / 100, max)) }} />
                  {s.break_even_rate_pct > 100 && <em style={{ left: w(1) }} />}
                </>
              )}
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
  );
}

/** §5.7 sentences that belong under the result, each with the values it explains. */
function SimFoot({ sim }: { sim: Simulation }) {
  const allSold = note(sim, 'all_sold');
  const notIncluded = note(sim, 'not_included');
  const breakEven = note(sim, 'break_even');
  if (!allSold && !notIncluded && !breakEven) return null;
  return (
    <p className="sim-foot sim-foot--end">
      {(allSold || notIncluded) && <>이익·투자 수익률: {[allSold, notIncluded].filter(Boolean).join(', ')}</>}
      {breakEven && (
        <>
          <br />
          손익분기: {breakEven}
        </>
      )}
    </p>
  );
}

function Kpi({ label, value, neg, sub }: { label: string; value: string; neg?: boolean; sub?: string | null }) {
  return (
    <div>
      <span>{label}</span>
      <b className={neg ? 'neg' : undefined}>{value}</b>
      {sub && <small className="sim-kpi__sub">{sub}</small>}
    </div>
  );
}

/**
 * [정가 | 행사가] above the result (DESIGN §14.5 `행사가`, 12/29 혜인 결정): shown only when the MD typed a 행사가. One
 * answer at a time, like a filter, instead of two bars side by side (김민지 #194). The prices are the typed ones; no
 * discount % (that would be fe arithmetic).
 */
export function PriceBasisFilter({
  regular,
  promo,
  basis,
  onPick,
}: {
  regular: string;
  promo: string;
  basis: 'regular' | 'promo';
  onPick: (b: 'regular' | 'promo') => void;
}) {
  const price = (s: string) => (/^\d+$/.test(s.trim()) ? ` ${won(Number(s.trim()))}` : '');
  const chip = (b: 'regular' | 'promo', label: string) => (
    <button type="button" className="sim-basis__chip" aria-pressed={basis === b} onClick={() => onPick(b)}>
      {label}
    </button>
  );
  return (
    <div className="sim-basis" role="group" aria-label="어느 판매가로 볼까요">
      {chip('regular', `정가${price(regular)}`)}
      {chip('promo', `행사가${price(promo)}`)}
      {basis === 'promo' && <span className="sim-basis__note">행사가로 계산한 결과예요. 확인할 점도 행사가 기준이에요.</span>}
    </div>
  );
}
