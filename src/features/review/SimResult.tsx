// 오른쪽 결과 (fe #61 이선진 시안, 12/21 혜인 확정; DESIGN §14.5): ① 결과 카드 ② 얼마에 팔아야 남을까? (손해 안 보는 가격과
// 내 판매가) ③ 1kg 막대 (판매가가 매입·수수료·배송·포장·고정비·이익 중 어디에 쓰이는지) ④ 지표 4개 ⑤ 매입가가 달라지면.
// Every number is the server's (BUSINESS_ANALYTICS v0.14 §5.8); the bars and the price line only place them (CLAUDE.md).
import { InfoTitle } from '../../components/common/InfoTitle';
import type { NoteKey, Scenario, Simulation, UnitBreakdown } from '../../services/api/simulationTypes';
import { num, pct, unitWord, won, wonMan } from './labels';
import { ResultMole } from './ReviewMole';
import { SHIP_EXTRA_NOTE } from './flow';

const note = (s: Simulation, key: NoteKey) => s.notes.find((n) => n.key === key)?.text ?? null;
const numVal = (v: number | string | null) => (typeof v === 'number' ? v : null);

/**
 * 결과 카드 (fe #61 이선진 시안, 12/21 혜인 확정): "양파 500kg을 모두 팔면 / 400,000원 남아요" with the mole on the right,
 * green when it pays, pink when it does not. The amount is the server's `profit`; the line under it is the server's
 * break-even quantity, or "팔수록 손해" when one unit sold brings in nothing (`break_even_qty` null, §5.9 C6). Nothing is
 * divided here, so every number stays the server's.
 */
export function SimHead({ sim, itemName = null, noSub = false }: { sim: Simulation; itemName?: string | null; noSub?: boolean }) {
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
        <span className="sim-label">입력값 기준 계산</span>
      </p>
      {whole ? (
        <InfoTitle as="h2" className="say" label="계산 설명" title={amount} info={whole} />
      ) : (
        <h2 className="say">{amount}</h2>
      )}
      {/* 12/31 혜인: 계산 화면에서는 바로 아래 핵심 지표(손익분기 물량·소진율)와 겹쳐서 숨겨요 */}
      {!noSub && <p className="sim-hero__sub">{sub}</p>}
      {deliveryMissing && <p className="sim-hero__miss">{deliveryMissing}</p>}
      <ResultMole loss={loss} />
    </div>
  );
}

/** `promo`: the answer is for 행사가 sent in place of 판매가 (DESIGN §14.5 `행사가`), so the price line names it 행사가. */
export function SimResult({ sim, promo = false, hideKpis = false }: { sim: Simulation; promo?: boolean; hideKpis?: boolean }) {
  const { revenue, profit } = sim;
  if (revenue === null || profit === null) return null;
  return (
    <div className="sim-res">
      {/* 1/2 혜인: 중요한 순서 — 매입가별 이익 → 손익분기 판매가 → 판매가 구성. 제목은 할 일(행동형), 원래 이름은 옆에 작게 */}
      {!hideKpis && <SimKpis sim={sim} />}
      <CostRangeRows sim={sim} compact />
      <PriceLine sim={sim} word={promo ? '행사가' : '내 판매가'} />
      {sim.unit_breakdown && <UnitBar sim={sim} b={sim.unit_breakdown} lead />}
      {!hideKpis && <SimFoot sim={sim} />}
    </div>
  );
}

/**
 * 핵심 지표 4칸 (마진율·투자 수익률·손익분기 물량·소진율). 12/31 혜인: 계산 화면에서는 남는 돈 바로 아래로 올리고,
 * 정의 문장(SimFoot)은 제목 옆 ⓘ에 접어요. `withHead`가 없으면 예전처럼 칸만.
 */
/** 12/31 멘토 테스트: 목표 마진을 바꿔도 위쪽 마진율이 그대로라 고장처럼 보였어요. 마진율은 지금 매입가의 실제 결과라 그대로가
 *  맞고, 목표와 견줘 `목표 n% 충족/미달`을 붙여요(③·⑤와 같은 말). 판단은 서버 값 `target_margin.purchase_price_gap`(매입가 − 목표 원가)의 부호.
 *  고른 공급사 견적이 배송비 별도면 서버 마진에 그 배송비가 없어서, ③·⑤처럼 판단을 빼고 `SHIP_EXTRA_NOTE`를 보여요 (fe #94 리뷰, 선진 1번·6번). */
export function targetVerdict(
  sim: Pick<Simulation, 'target_margin'>,
  target: string | undefined,
  extraShip = false,
): { tone: 'ok' | 'short' | 'muted'; text: string } | null {
  const t = target?.trim();
  if (extraShip) return { tone: 'muted', text: SHIP_EXTRA_NOTE };
  const gap = sim.target_margin?.purchase_price_gap;
  if (!t || gap === null || gap === undefined) return null;
  return gap <= 0 ? { tone: 'ok', text: `목표 ${t}% 충족` } : { tone: 'short', text: `목표 ${t}% 미달` };
}

export function SimKpis({
  sim,
  withHead = false,
  target,
  extraShip = false,
}: {
  sim: Simulation;
  withHead?: boolean;
  /** 목표 마진(%) 입력값 */
  target?: string;
  /** 고른 공급사 견적이 배송비 별도인지 */
  extraShip?: boolean;
}) {
  const verdict = targetVerdict(sim, target, extraShip);
  const loss = (sim.profit ?? 0) < 0;
  const u = unitWord(sim.base_unit);
  const beQty = sim.break_even_qty;
  const beRate = sim.break_even_rate_pct;
  const kpis = (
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
              <br />
              지금 매입가로 계산한 실제 결과예요. 목표 마진은 아래 목표 원가에 쓰여요.
            </>
          }
        />
        <b className={(sim.net_margin_pct ?? 0) < 0 ? 'neg' : undefined}>
          {sim.net_margin_pct === null ? '-' : pct(sim.net_margin_pct)}
        </b>
        {verdict && (
          <small className={`sim-kpi__goal is-${verdict.tone}`} data-testid="margin-goal">
            {verdict.text}
          </small>
        )}
      </div>
      <Kpi label="투자 수익률" value={sim.roi_pct === null ? '-' : pct(sim.roi_pct)} neg={loss} />
      <Kpi label="손익분기 물량" value={beQty === null ? '-' : `${num(beQty)}${u}`} sub={beQty === null ? '다 팔아도 손해예요' : null} />
      <Kpi label="손익분기 소진율" value={beRate === null ? '-' : pct(beRate)} neg={beRate !== null && beRate > 100} />
    </div>
  );
  if (!withHead) return kpis;
  return (
    <section className="sim-kpibox" aria-label="핵심 지표">
      <InfoTitle as="h2" title="핵심 지표" label="지표 설명 보기" info={<SimFoot sim={sim} />} />
      {kpis}
      {/* '…반영하지 않은 계산이에요'는 접지 않아요: 접혀 있으면 이익이 실제보다 크게 읽혀요 (BA §5.7, fe #94 리뷰 민지·선진). */}
      {note(sim, 'not_included') && <p className="sim-foot">{note(sim, 'not_included')}</p>}
    </section>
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
  const say = p > bep ? '보다 높아요' : p < bep ? '보다 낮아요' : '과 같아요';
  const allSold = note(sim, 'break_even_price');
  return (
    <section className="sim-price" aria-label="손익분기 판매가">
      <h2>
        행사가 하한선 확인하기 <small className="sim-h2sub">손익분기 판매가</small>
      </h2>
      <div className="sim-pnums">
        <div>
          <span>손해 안 보는 가격</span>
          <b>
            {won(bep)}/{u}
          </b>
        </div>
        <div className="me">
          <span>{word}</span>
          <b>
            {won(p)}/{u}
          </b>
        </div>
      </div>
      <p className="sim-price__say">
        {word}가 손해 안 보는 가격{say}.
        {allSold && <span className="sim-note"> {allSold}</span>}
      </p>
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
export function UnitBar({
  sim,
  b,
  buyLabel = '매입가',
  lead = false,
  title = '줄일 수 있는 비용 찾기',
}: {
  sim: Simulation;
  b: UnitBreakdown;
  buyLabel?: string;
  lead?: boolean;
  /** 1/2 혜인: 검토 기록(상사 보고)에서는 할 일 제목 대신 보고용 이름 */
  title?: string;
}) {
  const u = unitWord(sim.base_unit);
  const a = sim.assumptions;
  const p = numVal(a.selling_price.value);
  const parts: Part[] = [
    { key: 'purchase', label: buyLabel, amount: b.purchase, missing: false },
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
  // 12/31 혜인: 넓은 조각(그리기 폭 18% 이상)은 막대 안에 이름·금액을 바로 적고, 아래 칸에서는 빼요 (같은 숫자 두 번 X).
  const wide = (x: number) => x > 0 && Math.max(0, x) / total >= 0.18;
  return (
    <section className="sim-unit" aria-label="1단위 판매가 나눔">
      <h2>
        {title} <small className="sim-h2sub">판매가 구성{p === null ? '' : ` · ${one.slice(0, -1)} ${won(p)}`}</small>
      </h2>
      {/* 1/2 혜인: ① 오른쪽 칸은 제목 아래 한 줄 결론 먼저 (서버 unit_breakdown.profit) */}
      {lead && (
        <p className="sim-lead">
          {one.slice(0, -1)} 팔면 {b.profit < 0 ? <b className="neg">{won(-b.profit)} 모자라요</b> : <b className="pos">{won(b.profit)} 남아요</b>}
        </p>
      )}
      <div
        className="sim-ubar"
        role="img"
        aria-label={`${parts.map((x) => `${x.label} ${x.missing ? '미반영' : won(x.amount)}`).join(', ')}, ${loss ? '모자라는 돈' : '남는 돈'} ${won(Math.abs(b.profit))}`}
      >
        {parts.map((x) => (
          <div key={x.key} className={`sim-useg ${x.key}`} style={{ width: w(x.amount) }}>
            {wide(x.amount) && !x.missing && (
              <span className="sim-useg__in">
                {x.label} <b>{won(x.amount)}</b>
              </span>
            )}
          </div>
        ))}
        {!loss && (
          <div className="sim-useg profit" style={{ width: w(b.profit) }}>
            {wide(b.profit) && (
              <span className="sim-useg__in">
                남는 돈 <b>{won(b.profit)}</b>
              </span>
            )}
          </div>
        )}
        {loss && <div className="sim-ushort" style={{ width: w(-b.profit) }} />}
      </div>
      <div className="sim-ulegend">
        {parts.filter((x) => x.missing || !wide(x.amount)).map((x) => (
          <div key={x.key}>
            <span>
              <i className={`sim-sw ${x.key}`} />
              {x.label}
            </span>
            <b>{x.missing ? '미반영' : won(x.amount)}</b>
          </div>
        ))}
        {(loss || !wide(b.profit)) && (
        <div>
          <span>
            <i className={`sim-sw ${loss ? 'loss' : 'profit'}`} />
            {loss ? '모자라는 돈' : '남는 돈'}
          </span>
          <b className={loss ? 'neg' : 'pos'}>{won(Math.abs(b.profit))}</b>
        </div>
        )}
      </div>
    </section>
  );
}

/**
 * ⑤ 매입가가 달라지면 (§5.6), 판매 줄 (main #194 그래프 1번, 캔버스 Detail2 시안, 12/29 팀 댓글 합의): one line per
 * purchase price = the whole planned quantity. Gray = what must sell to break even, green = what sells after that
 * (profit). Below break even (rate over 100% or null) the line is red hatching with the loss. Amounts are the server's
 * `profit` (entered row: `sim.profit`; low/high: `cost_range.low/high.profit`); the widths only place
 * `break_even_rate_pct` (CLAUDE.md: no frontend calculation).
 */
export function CostRangeRows({
  sim,
  mineLabel = '입력값',
  compact = false,
  title = '시세 변동에 따른 이익 확인하기',
}: {
  sim: Simulation;
  mineLabel?: string;
  compact?: boolean;
  /** 1/2 혜인: 검토 기록(상사 보고)에서는 보고용 이름 */
  title?: string;
}) {
  const cr = sim.cost_range;
  if (!cr) return null;
  const u = unitWord(sim.base_unit);
  const c = numVal(sim.assumptions.purchase_price.value);
  const q = numVal(sim.assumptions.quantity.value);
  const me: Scenario | null =
    c === null || sim.margin_pct === null || sim.net_margin_pct === null
      ? null
      : {
          purchase_price: c,
          margin_pct: sim.margin_pct,
          net_margin_pct: sim.net_margin_pct,
          break_even_qty: sim.break_even_qty,
          break_even_rate_pct: sim.break_even_rate_pct,
          profit: sim.profit,
        };
  const rows: Array<[string, Scenario, boolean]> =
    cr.status === 'available' && cr.low && cr.high && me
      ? [
          ['낮을 때', cr.low, false],
          [mineLabel, me, true],
          ['높을 때', cr.high, false],
        ]
      : [];
  const netNote = note(sim, 'net_margin');
  // 12/31 혜인: 지수 기준은 평년(2021~2025 같은 달 평균)이라, 최근 24개월이 모두 평년보다 비싼 품목(딸기·포도)은
  // '낮을 때'도 입력값보다 높아요(BUSINESS_ANALYTICS §5.6). 숫자는 서버 값 그대로 두고 이유만 한 줄 붙여요.
  const lowAbove = rows.length > 0 && c !== null && cr.low!.purchase_price > c;
  const highBelow = rows.length > 0 && c !== null && cr.high!.purchase_price < c;
  const qty = q === null ? '' : `${num(q)}${u}`;
  // 1/2 혜인: ① 오른쪽 칸(compact)은 표 아래 회색 설명을 ⓘ 안으로 접어요. 주의(caution)는 계속 굵게 보여요.
  const costNote = note(sim, 'cost_range');
  const foot = [
    mineLabel === '입력값' ? costNote : costNote?.replace('입력한 매입가', mineLabel),
    lowAbove ? COST_RANGE_LOW_ABOVE.replace('입력값', mineLabel) : null,
    highBelow ? COST_RANGE_HIGH_BELOW.replace('입력값', mineLabel) : null,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className="sim-var">
      <div className="sim-vh">
        <InfoTitle
          as="h2"
          title={
            <>
              {title} <small className="sim-h2sub">매입가별 이익{qty ? ` · ${qty} 판매 기준` : ''}</small>
            </>
          }
          label="읽는 법 보기"
          info={
            <>
              이익·손해는 전량 판매 시 남거나 모자라는 돈이에요.
              {compact && foot && (
                <>
                  <br />
                  {foot}
                </>
              )}
            </>
          }
        />
        <span className="small">최근 24개월 도매가 변동 폭 적용</span>
      </div>
      {compact && mineLabel !== '입력값' && sim.profit !== null && (
        <p className="sim-lead">
          {mineLabel}로 사면 {qty}에{' '}
          {sim.profit < 0 ? <b className="neg">{wonMan(-sim.profit)} 손해예요</b> : <b className="pos">{wonMan(sim.profit)} 남아요</b>}
        </p>
      )}
      {cr.status === 'na' ? (
        <p className="sim-na">{cr.na_reason}</p>
      ) : (
        <>
          {/* 12/31 혜인: 세 줄 숫자 비교라 막대 대신 표 */}
          <table className="sim-vtable">
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">구분</span>
                </th>
                <th scope="col">매입가</th>
                <th scope="col">손익</th>
                {!compact && (
                  <th scope="col">
                    마진율{netNote && <small className="sim-note"> {netNote}</small>}
                  </th>
                )}
                <th scope="col">손익분기</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([t, sc, mine]) => (
                <VRow key={t} t={t} s={sc} mine={mine} u={u} qty={qty} noMargin={compact} />
              ))}
            </tbody>
          </table>
        </>
      )}
      {!compact && (note(sim, 'cost_range') || (cr.caution && cr.caution_reason) || lowAbove || highBelow) && (
        <p className="sim-foot">
          {mineLabel === '입력값' ? note(sim, 'cost_range') : note(sim, 'cost_range')?.replace('입력한 매입가', mineLabel)}
          {lowAbove && <> {COST_RANGE_LOW_ABOVE.replace('입력값', mineLabel)}</>}
          {highBelow && <> {COST_RANGE_HIGH_BELOW.replace('입력값', mineLabel)}</>}
          {cr.caution && cr.caution_reason && <b> {cr.caution_reason}</b>}
        </p>
      )}
      {compact && cr.caution && cr.caution_reason && (
        <p className="sim-foot">
          <b>{cr.caution_reason}</b>
        </p>
      )}
    </div>
  );
}

export const COST_RANGE_LOW_ABOVE =
  "최근 24개월은 가장 쌌던 달도 평년(2021~2025년 같은 달 평균)보다 비쌌어요. 그래서 '낮을 때'도 입력값보다 높아요.";
export const COST_RANGE_HIGH_BELOW =
  "최근 24개월은 가장 비쌌던 달도 평년(2021~2025년 같은 달 평균)보다 쌌어요. 그래서 '높을 때'도 입력값보다 낮아요.";

/** 매입가별 이익 표 한 줄 (12/31 혜인). 숫자는 모두 서버 값. */
function VRow({ t, s, mine, u, qty, noMargin = false }: { t: string; s: Scenario; mine: boolean; u: string; qty: string; noMargin?: boolean }) {
  const profit = s.profit ?? null;
  const loss = profit !== null && profit < 0;
  const rate = s.break_even_rate_pct;
  return (
    <tr className={mine ? 'me' : undefined}>
      <th scope="row">{t}</th>
      <td>
        {num(s.purchase_price)}원/{u}
      </td>
      <td className={profit === null ? undefined : loss ? 'neg' : 'pos'}>{profit === null ? '-' : `${loss ? '손해' : '이익'} ${wonMan(Math.abs(profit))}`}</td>
      {!noMargin && <td className={s.net_margin_pct < 0 ? 'neg' : undefined}>{pct(s.net_margin_pct)}</td>}
      <td>
        {s.break_even_qty === null ? (
          <span className="sim-vtable__sub">팔수록 손해라 회수할 수 없어요</span>
        ) : (
          <>
            {num(s.break_even_qty)}
            {u}
            {rate !== null && rate > 100 && <span className="sim-vtable__sub"><span className="sim-vtable__dot"> · </span>{qty || '물량'}으로는 못 미침</span>}
          </>
        )}
      </td>
    </tr>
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
