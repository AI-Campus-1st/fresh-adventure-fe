// 도입 검토의 사이드 패널 질문 칸 (1/1 혜인): '판매가 45,000원으로', '물량 두 배로'처럼 말하면 값을 바로 바꾸지 않고
// "42,900원 → 45,000원으로 바꿀까요? [적용]"을 보여 줘요(멘토 12/31 결정 1번). 적용하면 [되돌리기]가 생겨요.
// 칸 이름+숫자가 아닌 말은 지금처럼 일반 질문(AskNext)으로 가요. 숫자 계산(마진 등)은 전처럼 서버가 해요.
// '판매가 추천해 줘'는 무엇을 중요하게 보는지 먼저 물어요: [시세에 맞추기]는 ① 시세 시작값, [목표 마진 지키기]는
// 서버 시뮬레이션의 `target_margin.min_selling_price`(목표 마진을 맞추는 가장 낮은 판매가)를 그대로 제안해요. 새 계산식은 없어요.
import { useRef, useState } from 'react';
import { AiChat } from '../ask/AiChat';
import { AskNext } from '../ask/AskNext';
import { ToPanel } from '../ask/SidePanel';
import { setAsk } from '../ask/askState';
import { josa } from '../ask/askPlan';
import { applyOp, FIELD_NAME, isPct, koNumber, parseEdit, rejectReason, type EditField } from '../ask/editPlan';
import { num } from './labels';
import { marketHint } from './marketMonth';
import { toAssumptions, type Draft, type DraftInput } from './useSimulation';
import { apiPost } from '../../services/api/client';
import type { AssumptionName, SimulationBody } from '../../services/api/simulationTypes';

/** 패널에서 값을 바꾸면 ① 목표 원가가 'MD가 건드렸다'로 알아요(시세 달을 바꿔도 판매가를 함부로 바꾸지 않게). */
export const REVIEW_TOUCHED = 'fa-review-touched';

interface Props {
  itemId: string;
  step: string;
  unit: string;
  draft: Draft;
  update: (k: AssumptionName, patch: Partial<DraftInput>) => void;
  target: string;
  setTarget: (v: string) => void;
}

type Turn =
  | { n: number; q: string; kind: 'propose'; field: EditField; from: string; to: string; why?: string }
  | { n: number; q: string; kind: 'choose' }
  | { n: number; q: string; kind: 'askPurchase'; wholesale: number | null; month: string }
  | { n: number; q: string; kind: 'done'; field: EditField; from: string; to: string }
  | { n: number; q: string; kind: 'undone'; field: EditField; from: string; to: string }
  | { n: number; q: string; kind: 'reject' | 'info'; text: string };

export function ReviewAsk({ itemId, step, unit, draft, update, target, setTarget }: Props) {
  const [turn, setTurn] = useState<Turn | null>(null);
  const [n, setN] = useState(0);
  const valueOf = (f: EditField) => (f === 'target' ? target : draft[f].value);
  const show = (f: EditField, v: string) => (v.trim() === '' ? '비어 있음' : `${num(Number(v))}${isPct(f) ? '%' : f === 'quantity' || f === 'units_per_box' ? unit : '원'}`);
  const put = (f: EditField, v: string) => {
    window.dispatchEvent(new Event(REVIEW_TOUCHED));
    if (f === 'target') setTarget(v);
    else update(f, { value: v });
  };

  const won = (v: number) => `${num(v)}원`;
  const waiting = useRef(false); // '어떤 매입가로?'에 답을 기다리는 중
  // 목표 마진을 맞추는 가장 낮은 판매가: 서버가 계산해요(§5.2.1). 이 값은 판매가와 상관없어서, 판매가가 비었으면 아무 값이나 넣어 보내요.
  const keepMargin = async (k: number, q: string, purchase: number, lead: (w: string) => string) => {
    waiting.current = false;
    const cur = draft.selling_price.value.trim();
    const probe = cur !== '' && !Number.isNaN(Number(cur)) ? cur : String(marketHint(itemId)?.price ?? purchase * 2);
    const d: Draft = { ...draft, purchase_price: { ...draft.purchase_price, value: String(purchase) }, selling_price: { ...draft.selling_price, value: probe } };
    setTurn({ n: k, q, kind: 'info', text: '목표 마진을 맞추는 판매가를 계산하고 있어요…' });
    try {
      const r = (await apiPost<SimulationBody>('/simulations', { item_id: itemId, assumptions: toAssumptions(d, null, target) })).data;
      const tm = r.target_margin;
      const min = tm?.min_selling_price ?? null;
      if (min === null) {
        setTurn({ n: k, q, kind: 'info', text: tm?.na_reason ?? '지금 입력으로는 목표 마진을 맞추는 판매가를 계산할 수 없어요. 비용·물량 칸을 확인해 주세요.' });
        return;
      }
      setTurn({
        n: k,
        q,
        kind: 'propose',
        field: 'selling_price',
        from: cur,
        to: String(min),
        why: `${lead(won(purchase))} 목표 마진 ${target.trim()}%를 지키는 가장 낮은 판매가예요.`,
      });
    } catch {
      setTurn({ n: k, q, kind: 'info', text: '계산을 불러오지 못했어요. 잠시 뒤 다시 물어봐 주세요.' });
    }
  };
  const pickMargin = (k: number, q: string) => {
    if (target.trim() === '') {
      setTurn({ n: k, q, kind: 'info', text: "목표 마진을 먼저 정해 주세요. '목표 마진 25%로'처럼 말하면 돼요." });
      return;
    }
    if (draft.quantity.value.trim() === '') {
      setTurn({ n: k, q, kind: 'info', text: "초도 물량을 먼저 정해 주세요. 고정비를 물량으로 나눠서 계산해요. '물량 500'처럼 말하면 돼요." });
      return;
    }
    const pp = Number(draft.purchase_price.value.trim());
    if (draft.purchase_price.value.trim() !== '' && pp > 0) {
      void keepMargin(k, q, pp, (w) => `고른 공급사 매입가 ${w}일 때`);
      return;
    }
    const h = marketHint(itemId);
    waiting.current = true;
    setTurn({ n: k, q, kind: 'askPurchase', wholesale: h?.wholesale ? Math.round(h.wholesale) : null, month: h?.month ?? '최신 달' });
  };

  const intercept = (q: string): boolean => {
    const e = parseEdit(q);
    if (waiting.current && (!e || e.field === 'purchase_price')) {
      const v = koNumber(q);
      if (v !== null && v > 0) {
        setAsk({ clarify: null, switchTo: null, msg: null }, false);
        const k = n + 1;
        setN(k);
        void keepMargin(k, q, v, (w) => `매입가 ${w}일 때`);
        return true;
      }
    }
    waiting.current = false;
    if (!e) return false;
    setAsk({ clarify: null, switchTo: null, msg: null }, false);
    const k = n + 1;
    setN(k);
    const name = FIELD_NAME[e.field];
    if ('recommend' in e && e.field === 'selling_price') {
      setTurn({ n: k, q, kind: 'choose' });
      return true;
    }
    if ('recommend' in e) {
      setTurn({ n: k, q, kind: 'info', text: `${josa(name, '을', '를')} 추천하는 기능은 준비 중이에요. 지금은 '${name} 45,000원으로'처럼 값을 말해 주세요.` });
      return true;
    }
    if (e.field === 'purchase_price' && step !== 'detail') {
      setTurn({ n: k, q, kind: 'info', text: '매입가는 ③ 매입 조건 비교에서 공급사를 고르면 그 단가로 정해져요. 공급사 자세히 보기 화면에서 바꿀 수 있어요.' });
      return true;
    }
    const cur = valueOf(e.field).trim();
    const next = applyOp(e.field, cur === '' || Number.isNaN(Number(cur)) ? null : Number(cur), e.op);
    if (next === null) {
      setTurn({ n: k, q, kind: 'info', text: `${josa(name, '이', '가')} 비어 있어서 올리거나 내릴 수 없어요. '${name} 45,000원으로'처럼 값을 말해 주세요.` });
      return true;
    }
    const why = rejectReason(e.field, next);
    if (why) {
      setTurn({ n: k, q, kind: 'reject', text: `현실적으로 어려운 값이에요. ${why} 다른 값을 말해 주세요.` });
      return true;
    }
    setTurn({ n: k, q, kind: 'propose', field: e.field, from: cur, to: String(next) });
    return true;
  };

  const chips = ['판매가 추천해 줘', '판매가 3,000원 올려 줘', '목표 마진 25%로', '물량 두 배로'];
  const t = turn;
  return (
    <>
      <ToPanel slot="ask">
        <AskNext view="other" cur={[itemId]} intercept={intercept} chips={chips} />
      </ToPanel>
      {t && (
        <ToPanel slot="answer">
          {t.kind === 'choose' ? (
            <AiChat key={`${t.n}-choose`} q={t.q} text="판매가를 정할 때 무엇을 더 중요하게 볼까요?">
              <div className="ai-switch">
                {(() => {
                  const h = marketHint(itemId);
                  const mp = h?.price ?? null;
                  return h && mp ? (
                    <button
                      type="button"
                      className="btn"
                      onClick={() =>
                        draft.selling_price.value.trim() === String(mp)
                          ? setTurn({ n: t.n, q: t.q, kind: 'info', text: `판매가가 이미 ${h.month} KAMIS 대형마트 판매가(${won(mp)})예요. 목표 마진에 맞춘 값이 궁금하면 '판매가 추천해 줘'에서 [목표 마진 지키기]를 눌러 주세요.` })
                          : setTurn({ n: t.n, q: t.q, kind: 'propose', field: 'selling_price', from: draft.selling_price.value.trim(), to: String(mp), why: `${h.month} KAMIS 대형마트 판매가예요.` })
                      }
                    >
                      시세에 맞추기 ({won(mp)})
                    </button>
                  ) : null;
                })()}
                <button type="button" className="btn" onClick={() => pickMargin(t.n, t.q)}>
                  목표 마진 지키기
                </button>
              </div>
            </AiChat>
          ) : t.kind === 'askPurchase' ? (
            <AiChat
              key={`${t.n}-ask`}
              q={t.q}
              text={`어떤 매입가로 계산할까요? 아직 고른 공급사가 없어요. '20,000원'처럼 말해 주세요.${t.wholesale ? ` ${t.month} KAMIS 도매가(${won(t.wholesale)})로 먼저 볼 수도 있어요. 실제 매입가와는 다를 수 있어요.` : ''}`}
            >
              {t.wholesale ? (
                <div className="ai-switch">
                  <button type="button" className="btn" onClick={() => void keepMargin(t.n, t.q, t.wholesale as number, (w) => `${t.month} KAMIS 도매가 ${josa(w, '을', '를')} 매입가로 볼 때`)}>
                    도매가 {josa(won(t.wholesale), '으로', '로')} 계산
                  </button>
                </div>
              ) : null}
            </AiChat>
          ) : t.kind === 'propose' ? (
            <AiChat key={`${t.n}-p-${t.to}`} q={t.q} text={`${t.why ? `${t.why} ` : ''}${FIELD_NAME[t.field]}: ${show(t.field, t.from)} → ${josa(show(t.field, t.to), '으로', '로')} 바꿀까요? 누르기 전에는 바뀌지 않아요.`}>
              <div className="ai-switch">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    put(t.field, t.to);
                    setTurn({ ...t, kind: 'done' });
                  }}
                >
                  적용
                </button>
                <button type="button" className="btn" onClick={() => setTurn(null)}>
                  그대로 두기
                </button>
              </div>
            </AiChat>
          ) : t.kind === 'done' ? (
            <AiChat key={`${t.n}-done`} q={t.q} text={`${josa(FIELD_NAME[t.field], '을', '를')} ${josa(show(t.field, t.to), '으로', '로')} 바꿨어요. 결과가 새로 계산돼요.`}>
              <div className="ai-switch">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    put(t.field, t.from);
                    setTurn({ ...t, kind: 'undone' });
                  }}
                >
                  되돌리기 ({show(t.field, t.from)})
                </button>
              </div>
            </AiChat>
          ) : t.kind === 'undone' ? (
            <AiChat key={`${t.n}-undone`} q={t.q} text={`${josa(FIELD_NAME[t.field], '을', '를')} ${josa(show(t.field, t.from), '으로', '로')} 되돌렸어요.`} />
          ) : (
            <AiChat key={t.n} q={t.q} text={t.text} />
          )}
        </ToPanel>
      )}
    </>
  );
}
