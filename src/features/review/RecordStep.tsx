// ⑤ 결정·기록 (캔버스에 Step4 시안 없음 · Main 설명: 도입 / 보류(조건) / 포기, 보고용 요약) 과 다시 검토(시안 Recheck).
// 저장은 POST /v1/reviews (목업: 메모리) + 이 브라우저 localStorage(다시 검토가 읽어요). 숫자는 서버 값만 써요.
import { NextBar } from './StepBar';
import { useState } from 'react';
import { toHash } from '../../app/router';
import { ApiError, apiPost } from '../../services/api/client';
import type { Simulation } from '../../services/api/simulationTypes';
import { priceOf, SHIP_EXTRA_NOTE, shipExtra, simWait, sourceOf, useFlow, usePlan, useSims, type Quote } from './flow';
import { num, pct, unitWord, won, wonMan } from './labels';
import type { FlowProps } from './SuppliersStep';
import { toAssumptions } from './useSimulation';
import { accountPrefix, goLogin, refreshLogin, useLogin } from '../auth/login';
import { seoulDate } from '../report/reportLogic';

type Decision = 'adopt' | 'hold' | 'drop';
const DECISION_LABEL: Record<Decision, string> = { adopt: '도입', hold: '보류 (조건)', drop: '포기' };
// be ReviewStatus는 draft·in_review·on_hold·approval_requested만 있어요. 도입=결재 요청, 보류=보류, 포기=초안으로 임시로 맞춰요.
const STATUS: Record<Decision, string> = { adopt: 'approval_requested', hold: 'on_hold', drop: 'draft' };

export interface SavedRecord {
  at: string;
  decision: Decision;
  supplierId: string;
  supplierName: string;
  price: number;
  quote: Quote | null;
  condition: string;
  memo: string;
  selling: string;
  target: string;
  commission: string;
  shipping: string;
  packaging: string;
  netMargin: number | null;
  beQty: number | null;
  beRate: number | null;
  /** 12/31 혜인: 같은 계산을 다시 만들 수 있게 나머지 입력값·결과도 저장 (이전 기록에는 없음 → 화면에 '저장 안 됨'). */
  quantity?: string;
  unitsPerBox?: string;
  fixedCost?: string;
  profit?: number | null;
  orderAmount?: number | null;
  maxPurchase?: number | null;
  /** 1/2 혜인: 저장할 때 ③에서 비교한 공급사 전부 (보고용 비교표·그래프). 이전 기록에는 없어요. */
  compared?: ComparedRow[];
  /** 1/2 혜인: 고른 공급사로 한 서버 계산 그대로 (기록 화면의 판매가 구성·매입가별 이익 그래프). 이전 기록에는 없어요. */
  sim?: Simulation;
}

/** 저장할 때 비교한 공급사 한 곳. 값은 그때 서버 계산 그대로예요. */
export interface ComparedRow {
  id: string;
  name: string;
  /** quote = 받은 견적, listed = 온라인도매시장 등록 단가, own = 직접 입력·지난 단가 */
  source: 'quote' | 'listed' | 'own';
  price: number;
  quote: Quote | null;
  netMargin: number | null;
  gap: number | null;
  beQty: number | null;
  beRate: number | null;
  orderAmount: number | null;
  shipExtra: boolean;
}

/** 1/2 혜인(멘토: 실제 견적 최소 2곳 비교 후 상부 보고): '도입(결재 요청)'은 받은 견적이 이만큼 있어야 저장돼요. */
export const MIN_QUOTES_TO_ADOPT = 2;
/** 도입(결재 요청)만 막아요. 보류·포기는 견적 수와 상관없이 저장해요(1/2 혜인). */
export const adoptBlockedBy = (decision: Decision, quoteCount: number) => decision === 'adopt' && quoteCount < MIN_QUOTES_TO_ADOPT;
const recKey = (id: string) => `${accountPrefix('fa.review.records.')}${id}`; // 계정마다 따로
export function loadRecords(itemId: string): SavedRecord[] {
  try {
    return JSON.parse(localStorage.getItem(recKey(itemId)) ?? '[]') as SavedRecord[];
  } catch {
    return [];
  }
}

function summary(name: string, itemName: string, price: number, s: Simulation | undefined, u: string, target: string): string {
  if (!s) return '';
  const be = s.break_even_qty != null ? `손익분기 ${num(s.break_even_qty)}${u} (${pct(s.break_even_rate_pct ?? 0)})` : '다 팔아도 손해';
  return `${itemName} · ${name} ${won(price)}/${u} 기준 마진율 ${s.net_margin_pct !== null ? pct(s.net_margin_pct) : '-'} (목표 ${target || '-'}%) · ${be} · 총 매입 ${s.order_amount != null ? wonMan(s.order_amount) : '-'}. 넣은 값으로 한 계산이에요.`;
}

export function RecordStep({ itemId, itemName, steps, draft, promo, target }: FlowProps) {
  const [flow] = useFlow(itemId);
  const { plan } = usePlan(itemId, draft, promo, target);
  const u = unitWord(plan?.base_unit ?? 'kg');
  const cols = flow.picks.filter((p) => priceOf(p, flow) !== null);
  const [pick, setPick] = useState(cols[0]?.id ?? '');
  const [decision, setDecision] = useState<Decision>('hold');
  const [condition, setCondition] = useState('');
  const [memo, setMemo] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const loggedIn = useLogin();
  const chosen = cols.find((c) => c.id === pick) ?? cols[0];
  const price = chosen ? (priceOf(chosen, flow) as number) : null;
  // 1/2: 비교한 공급사 전부 계산해서 같이 저장해요 (기록 보고서의 비교표·그래프).
  const simSt = useSims(itemId, draft, target, cols.map((c) => ({ key: c.id, price: priceOf(c, flow) as number })));
  const quoteCount = cols.filter((c) => !!flow.quotes[c.id]).length;
  const adoptBlocked = adoptBlockedBy(decision, quoteCount);
  const s = chosen ? simSt.sims[chosen.id] : undefined;
  const extraShip = chosen ? shipExtra(flow.quotes[chosen.id]?.terms) : false;
  const text = chosen && price !== null ? summary(chosen.name, itemName, price, s, u, target) : '';

  const save = async () => {
    if (!loggedIn) return goLogin('save');
    if (!chosen || price === null || adoptBlocked) return;
    const opinion = [`[${DECISION_LABEL[decision]}] ${chosen.name} ${won(price)}/${u}`, decision === 'hold' && condition ? `조건: ${condition}` : '', memo]
      .filter(Boolean)
      .join('\n');
    const d = { ...draft, purchase_price: { ...draft.purchase_price, value: String(price) } };
    try {
      await apiPost('/reviews', { item_id: itemId, assumptions: toAssumptions(d, null, target), opinion, status: STATUS[decision], price_basis: 'regular' });
      const rec: SavedRecord = {
        at: seoulDate(),
        decision,
        supplierId: chosen.id,
        supplierName: chosen.name,
        price,
        quote: flow.quotes[chosen.id] ?? null,
        condition,
        memo,
        selling: draft.selling_price.value,
        target,
        commission: draft.commission_pct.value,
        shipping: draft.shipping_cost.value,
        packaging: draft.packaging_cost.value,
        netMargin: s?.net_margin_pct ?? null,
        beQty: s?.break_even_qty ?? null,
        beRate: s?.break_even_rate_pct ?? null,
        quantity: draft.quantity.value,
        unitsPerBox: draft.units_per_box.value,
        fixedCost: draft.fixed_cost.value,
        profit: s?.profit ?? null,
        orderAmount: s?.order_amount ?? null,
        maxPurchase: s?.target_margin?.max_purchase_price ?? null,
        sim: s ?? undefined,
        compared: cols.map((c) => {
          const cs = simSt.sims[c.id];
          const q = flow.quotes[c.id] ?? null;
          return {
            id: c.id,
            name: c.name,
            source: q ? 'quote' : c.source === 'listed' ? 'listed' : 'own',
            price: priceOf(c, flow) as number,
            quote: q,
            netMargin: cs?.net_margin_pct ?? null,
            gap: cs?.target_margin?.purchase_price_gap ?? null,
            beQty: cs?.break_even_qty ?? null,
            beRate: cs?.break_even_rate_pct ?? null,
            orderAmount: cs?.order_amount ?? null,
            shipExtra: shipExtra(q?.terms),
          };
        }),
      };
      localStorage.setItem(recKey(itemId), JSON.stringify([rec, ...loadRecords(itemId)]));
      setSaved(`저장했어요 (${loadRecords(itemId).length}차 검토).`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'login_required') {
        void refreshLogin();
        return goLogin('save');
      }
      setSaved(`저장하지 못했어요. ${e instanceof Error ? e.message : String(e)}`); // "ApiError:" 없이 서버 문구만(민지 리뷰 12/31 3번)
    }
  };

  const records = loadRecords(itemId);

  return (
    <>
      <div className="ts-head">
        {/* 1/2 혜인: 품목 이름은 화면 제목 '[품목 ⌄] 도입 검토'로 옮기고 단계 제목 줄은 뺐어요. 단계 이름은 단계 표시에 있어요. */}
        {steps}
        <p>비교와 견적을 보고 도입·보류·포기를 정해 기록으로 남겨요. 결정은 직접 해요. 보류하면 조건을 적어 두고 나중에 같은 계산을 다시 열어요.</p>
      </div>

      {cols.length === 0 ? (
        <section className="fl-box">
          <p className="ts-muted">기록할 공급사가 없어요. 공급사 찾기에서 공급사를 고르거나 요청·견적 받기에서 견적을 넣어 주세요.</p>
        </section>
      ) : (
        <section className="ts-set" aria-labelledby="rec-set-title">
          {/* 12/31 혜인: ①처럼 소제목 + 진한 구분선 */}
          <div className="ts-set__head">
            <h2 id="rec-set-title">결정 남기기</h2>
          </div>
        <div className="ts-wrap">
          <section className="ts-in">
            <label className="ts-f">
              <span>공급사</span>
              <select value={chosen?.id} onChange={(e) => setPick(e.target.value)}>
                {cols.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {won(priceOf(c, flow) as number)} ({sourceOf(c, flow)})
                  </option>
                ))}
              </select>
            </label>
            <div className="fl-chips" role="radiogroup" aria-label="결정">
              {(Object.keys(DECISION_LABEL) as Decision[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={decision === k} className={decision === k ? 'on' : undefined} onClick={() => setDecision(k)}>
                  {DECISION_LABEL[k]}
                </button>
              ))}
            </div>
            {decision === 'hold' && (
              <label className="ts-f">
                <span>보류 조건 (다시 열 때 이 조건과 견줘요)</span>
                <input className="fl-input" placeholder={`예: ${chosen?.name ?? 'A 농원'} ${plan?.regular?.max_purchase_price ? won(plan.regular.max_purchase_price) : ''}/${u} 이하`} value={condition} onChange={(e) => setCondition(e.target.value)} />
              </label>
            )}
            <label className="ts-f">
              <span>메모 (의견)</span>
              <textarea className="fl-input" rows={4} value={memo} onChange={(e) => setMemo(e.target.value)} />
            </label>
            <p className={`rec-quotes${quoteCount >= MIN_QUOTES_TO_ADOPT ? ' is-ok' : ''}`}>
              비교한 공급사 {cols.length}곳 · 받은 견적 <b>{quoteCount}곳</b>
              {quoteCount < MIN_QUOTES_TO_ADOPT && ' · 도입(결재 요청)은 실제 견적 2곳 이상을 비교해야 올릴 수 있어요'}
            </p>
            {adoptBlocked && (
              <p className="rec-block" role="alert">
                견적 {MIN_QUOTES_TO_ADOPT - quoteCount}곳을 더 받아야 도입으로 저장할 수 있어요. 등록 단가는 견적으로 치지 않아요.{' '}
                <a href={toHash('review', itemId, 'request')}>요청·견적 받기 ›</a> <a href={toHash('inbox')}>받은 견적함 ›</a>
              </p>
            )}
            <button type="button" className="btn primary" onClick={save} disabled={adoptBlocked}>
              {loggedIn ? '기록 저장' : '기록 저장 · 로그인'}
            </button>
            {saved && (
              <p className="ts-muted">
                {saved}{' '}
                {saved.startsWith('저장했어요') && <a href={toHash('reviews', `${itemId}-v${loadRecords(itemId).length}`)}>기록 보기 ›</a>}
              </p>
            )}
          </section>
          <section className="ts-out">
            <div className="ts-card ts-card--main">
              <span className="ts-muted">품의용 요약</span>
              <strong className="fl-big">{s?.net_margin_pct != null ? `마진율 ${pct(s.net_margin_pct)} · 목표 ${target || '-'}%${extraShip ? ` · ${SHIP_EXTRA_NOTE}` : ''}` : chosen ? simWait(simSt, chosen.id) : '-'}</strong>
              <p className="ts-big">{text}</p>
              <button type="button" className="btn fl-self" onClick={() => void navigator.clipboard?.writeText(text)}>
                요약 복사
              </button>
            </div>
          </section>
        </div>
        </section>
      )}

      {records.length > 0 && (
        <section className="fl-box">
          <h2>남긴 기록</h2>
          <ul className="fl-list">
            {records.map((r, i) => (
              <li key={i}>
                <a href={toHash('reviews', `${itemId}-v${records.length - i}`)}>
                  <b>{records.length - i}차</b>
                </a>{' '}
                · <b>{r.at}</b> · {DECISION_LABEL[r.decision]} · {r.supplierName} {won(r.price)}/{u}
                {r.condition ? ` · 조건 "${r.condition}"` : ''}
                {r.decision === 'hold' && (
                  <a className="btn fl-sm" href={toHash('review', itemId, 'recheck')}>
                    다시 검토 →
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <NextBar itemId={itemId} back={{ step: 'request', label: '요청·견적 받기' }} status="마지막 단계예요. 도입·보류·포기 중 하나로 남겨요." />
    </>
  );
}

const same = (a: string, b: string) => (a.trim() || '-') === (b.trim() || '-');

export function RecheckStep({ itemId, draft, target }: FlowProps) {
  const [flow] = useFlow(itemId);
  const loggedIn = useLogin();
  const rec = loadRecords(itemId).find((r) => r.decision === 'hold');
  const u = unitWord(itemId === 'F02' ? 'count' : 'kg');
  const q = rec ? flow.quotes[rec.supplierId] : undefined;
  const now = q?.price ?? rec?.price ?? null;
  const simSt = useSims(itemId, draft, target, rec && now !== null ? [{ key: 'now', price: now }] : []);
  const s = simSt.sims.now;
  const extraShip = shipExtra(q?.terms ?? rec?.quote?.terms);

  if (!loggedIn) {
    return (
      <section className="fl-box">
        <h2>다시 검토</h2>
        <p className="ts-muted">다시 검토는 로그인하면 쓸 수 있어요.</p>
        <button type="button" className="btn primary fl-self" onClick={() => goLogin('save')}>
          로그인
        </button>
      </section>
    );
  }
  if (!rec) {
    return (
      <section className="fl-box">
        <h2>다시 검토</h2>
        <p className="ts-muted">보류한 기록이 없어요. 결정·기록에서 보류로 저장하면 여기서 다시 열 수 있어요.</p>
        <a className="btn fl-self" href={toHash('review', itemId, 'record')}>
          결정·기록으로
        </a>
      </section>
    );
  }
  const gap = s?.target_margin?.purchase_price_gap ?? null;
  // 배송비 별도면 단가만 계산한 마진이라 '충족'으로 보이지 않게 해요 (선진 1번·6번).
  const ok = gap !== null && gap <= 0 && !extraShip;
  const rows: Array<[string, string, string, string]> = [
    ['단가', `${won(rec.price)}/${u}`, now !== null ? `${won(now)}/${u}` : '-', now === rec.price ? '같음' : now !== null && now < rec.price ? '낮아짐' : '높아짐'],
    ['가격 조건', rec.quote?.terms || '-', q?.terms || '-', same(rec.quote?.terms ?? '', q?.terms ?? '') ? '같음' : '달라짐 · 확인 필요'],
    ['유통기한', rec.quote?.shelf || '-', q?.shelf || '-', same(rec.quote?.shelf ?? '', q?.shelf ?? '') ? '같음' : '달라짐 · 확인 필요'],
    ['등급·크기', rec.quote?.grade || '-', q?.grade || '-', same(rec.quote?.grade ?? '', q?.grade ?? '') ? '같음' : '달라짐 · 확인 필요'],
    ['MOQ', rec.quote?.moq || '-', q?.moq || '-', same(rec.quote?.moq ?? '', q?.moq ?? '') ? '같음' : '달라짐 · 확인 필요'],
    [
      '판매가 · 목표 마진',
      `${won(Number(rec.selling || 0))} · ${rec.target || '-'}%`,
      `${won(Number(draft.selling_price.value || 0))} · ${target || '-'}%`,
      same(rec.selling + rec.target, draft.selling_price.value + target) ? '같음 (목표 원가)' : '달라짐',
    ],
    [
      '수수료 · 배송·포장',
      `${rec.commission || '-'}% · ${rec.shipping || '-'}원 + ${rec.packaging || '-'}원`,
      `${draft.commission_pct.value || '-'}% · ${draft.shipping_cost.value || '-'}원 + ${draft.packaging_cost.value || '-'}원`,
      same(rec.commission + rec.shipping + rec.packaging, draft.commission_pct.value + draft.shipping_cost.value + draft.packaging_cost.value) ? '같음 (비용 가정)' : '달라짐',
    ],
  ];

  return (
    <>
      <div className="fl-row">
        <a className="btn" href="#/ai">
          ← 첫 화면 · 보류 중인 검토
        </a>
      </div>
      <div className="ts-head">
        <p>{rec.at} 보류한 검토를 다시 열었어요 · 지난 기준과 비용 가정을 그대로 불러왔어요</p>
        <h1 className="ts-title">
          {rec.supplierName} {q ? '새 견적' : '지난 단가'} {now !== null ? `${won(now)}/${u}` : ''}
        </h1>
      </div>
      <section className={`fl-recheck${ok ? ' ok' : ''}`}>
        <div>
          {rec.condition && (
            <span>
              보류할 때 남긴 조건 <strong>"{rec.condition}"</strong> · 조건을 지켰는지는 직접 확인해 주세요
            </span>
          )}
          <strong className="fl-big">
            마진율 {s?.net_margin_pct != null ? pct(s.net_margin_pct) : simWait(simSt, 'now')} · 목표 {target || '-'}%{' '}
            {extraShip ? SHIP_EXTRA_NOTE : gap === null ? '' : ok ? '목표 마진 충족' : '목표 마진 미달'}
          </strong>
          <span>
            손익분기 {s?.break_even_qty != null ? `${num(s.break_even_qty)}${u} (${pct(s.break_even_rate_pct ?? 0)})` : '-'} · 지난번{' '}
            {rec.beQty != null ? `${num(rec.beQty)}${u} (${pct(rec.beRate ?? 0)})` : '-'}
          </span>
        </div>
        <span className="ts-muted">지난번 비용 기준 · 최종 도입 여부는 직접 정해요</span>
      </section>
      <section className="fl-box">
        <h2>지난번과 달라진 점</h2>
        <div className="fl-scroll">
          <table className="fl-table">
            <thead>
              <tr>
                <th>항목</th>
                <th>{rec.at} (보류 때)</th>
                <th>{q ? '이번 견적' : '지금'}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map(([k, a, b, d]) => (
                <tr key={k} className={d.startsWith('낮아') ? 'good' : d.includes('확인') ? 'warn' : undefined}>
                  <td>{k}</td>
                  <td>{a}</td>
                  <td>
                    <strong>{b}</strong>
                  </td>
                  <td className="ts-muted">{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {rec.memo && (
        <section className="fl-box">
          <h2>지난번 메모</h2>
          <p className="ts-big">{rec.memo}</p>
        </section>
      )}
      <div className="fl-row fl-row--start">
        <a className="btn primary" href={toHash('review', itemId, 'record')}>
          결정·기록으로
        </a>
        <a className="btn" href={toHash('review', itemId, 'compare')}>
          다른 견적과 다시 비교
        </a>
      </div>
    </>
  );
}
