// ① 목표 원가 (캔버스 시안 Step1 그대로, main #202 §1·기획안 v5.6 §4.7). 왼쪽 입력 카드, 오른쪽 결과 카드 · 매입가 가격선 ·
// 행사 계획 참고 · 시장 근거 · 다음 단계. 숫자는 모두 서버 값(제안 API `POST /v1/simulations/target-plan`, 목업 응답)이고
// 화면은 놓기만 해요(CLAUDE.md). 입력은 ④ 견적 확인과 같은 draft를 써요(매입가만 ④에서 넣어요).
// 시안과 다른 점 (팀 결정): 행사는 % 칩 대신 원 단위 행사가(main #194, DESIGN v0.7.17), 네이버 광고 시세 카드 없음(약관,
// 민지 #194 12/29), "③에서 공급사 단가를 이 줄 위에 찍어 볼 수 있어요" 없음(그래프 개선안은 1번만, #194).
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ApiError, apiGet, apiPost } from '../../services/api/client';
import type { ItemApi } from '../../components/charts/apiTypes';
import type { AssumptionName, MarketOverview, Simulation, SimulationBody, TargetPlan, TargetPlanBody, TargetPlanPrice } from '../../services/api/simulationTypes';
import { CostRangeRows, UnitBar } from './SimResult';
import { KamisHistoryStrip } from './TargetBlocks';
import { toAssumptions, type Draft, type DraftInput } from './useSimulation';
import { num, unitWord, won } from './labels';
import { InfoTitle } from '../../components/common/InfoTitle';
import { PromoMarket, usePromoMarket } from './PromoMarket';
import { KpiBoard } from '../intel/Kpi';
import '../intel/intel.css';
import { isoWeekThursday, weekOfMonthLabel } from '../../components/charts/adapters';
import { monthAction, monthNote, setMarketHint, startPrice, ymLabel } from './marketMonth';
import { REVIEW_TOUCHED } from './ReviewAsk';
import { NextBar } from './StepBar';
import { josa } from '../ask/askPlan';
import { adStart, loadTargetStart, MARKUP_REF, PROMO_AD_PCT, promoStart, markupStart, MARGIN_PROXY_N, MARGIN_REF, MARGIN_REF_PROXY, MARGIN_SOURCE_URL, marginStart, pctText, QTY_BOXES, QTY_REF, qtyStart, saveTargetStart } from './marginRef';

/**
 * ISO week (MK02 onset) as an MD reads it: '10월 넷째 주'. 해는 응답의 `meta.as_of` 해예요(출하 달력 C5와 같은 기준).
 * 오늘 해를 쓰면 1/1부터 일부 주가 한 주 밀려요(fe #94 선진 리뷰 12/31 3번, 예: 36주 9월 첫째 주 → 둘째 주).
 */
export function onsetText(week: number, year: number): string {
  if (!Number.isInteger(year)) return `${week}주차`;
  try {
    const d = isoWeekThursday(year, week);
    return `${d.getUTCMonth() + 1}월 ${weekOfMonthLabel(d.getUTCDate())}`;
  } catch {
    return `${week}주차`;
  }
}

const comma = (s: string) => (/^\d+$/.test(s) ? Number(s).toLocaleString('ko-KR') : s);
const adKey = (id: string) => `fa.review.promoAd.${id}`;

type PlanState = { state: 'idle' } | { state: 'ok'; data: TargetPlan; notes: string[] } | { state: 'error'; message: string };

// 답은 보낸 조건과 같이 저장해요. 조건을 바꾸면 새 답이 올 때까지 'idle'(계산하는 중…)이고, 앞 목표 원가나 앞 오류를 보여 주지 않아요
// (fe #94 리뷰, 민지 3번).
function useTargetPlan(itemId: string, draft: Draft, promo: string, ad: string, target: string, ym: string | null): PlanState {
  const [got, setGot] = useState<{ key: string; res: PlanState } | null>(null);
  const key = JSON.stringify([itemId, draft, promo, ad, target, ym]);
  useEffect(() => {
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      const n = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : null);
      apiPost<TargetPlanBody>(
        '/simulations/target-plan',
        // ym은 MD가 달을 골랐을 때만 보내요(be #53 전 서버는 모르는 칸이라).
        { item_id: itemId, assumptions: toAssumptions(draft, null, target), promo_price: n(promo), promo_ad_cost: n(ad), ...(ym ? { ym } : {}) },
        { signal: ctrl.signal },
      )
        .then((b) => setGot({ key, res: { state: 'ok', data: b.data, notes: b.meta.notes } }))
        .catch((e: unknown) => {
          if (ctrl.signal.aborted) return;
          setGot({ key, res: { state: 'error', message: e instanceof ApiError ? e.message : String(e) } });
        });
    }, 300);
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
    // key covers itemId, draft, promo, ad and target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return got?.key === key ? got.res : { state: 'idle' };
}

/**
 * 목표 원가로 샀을 때 (1/1 혜인): '이 단가로 계산해 보기'와 같은 서버 계산(/v1/simulations)을 매입가 = 정가 목표 원가로
 * 한 번 더 불러 판매가 구성·매입가별 이익·KAMIS 24개월 비교를 ①에서도 보여요. 숫자는 모두 서버 값이에요(CLAUDE.md).
 */
function useTargetSim(itemId: string, draft: Draft, target: string, buy: number | null): Simulation | null {
  const [got, setGot] = useState<{ key: string; sim: Simulation | null } | null>(null);
  const key = JSON.stringify([itemId, draft, target, buy]);
  useEffect(() => {
    if (buy === null) return;
    const ctrl = new AbortController();
    const d: Draft = { ...draft, purchase_price: { ...draft.purchase_price, value: String(buy) } };
    apiPost<SimulationBody>('/simulations', { item_id: itemId, assumptions: toAssumptions(d, null, target) }, { signal: ctrl.signal })
      .then((b) => setGot({ key, sim: b.data }))
      .catch(() => {
        if (!ctrl.signal.aborted) setGot({ key, sim: null });
      });
    return () => ctrl.abort();
    // key covers itemId, draft, target and buy.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return buy !== null && got?.key === key ? got.sim : null;
}

/** 관심 시작 주 (MK02 onset) and the item's shipping months, for the 행사 참고 and 시즌 lines. */
function useItemFacts(itemId: string) {
  const [onset, setOnset] = useState<{ week: number; year: number } | null>(null);
  const [item, setItem] = useState<ItemApi | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    apiGet<{ data: { onset_week: number | null }; meta: { as_of: string | null } }>(`/items/${encodeURIComponent(itemId)}/onset`, { signal: ctrl.signal })
      .then((b) => {
        const year = Number((b.meta.as_of ?? '').slice(0, 4));
        // as_of가 없으면 주를 달로 바꾸지 않아요('n주차'로): 해를 모르는 채 오늘 해로 놓지 않으려고요.
        setOnset(b.data.onset_week === null ? null : { week: b.data.onset_week, year: Number.isInteger(year) && year > 2000 ? year : NaN });
      })
      .catch(() => setOnset(null));
    apiGet<{ data: ItemApi[] }>('/items', { signal: ctrl.signal })
      .then((b) => setItem(b.data.find((i) => i.item_id === itemId) ?? null))
      .catch(() => setItem(null));
    return () => ctrl.abort();
  }, [itemId]);
  return { onset, item };
}

interface Props {
  itemId: string;
  itemName: string;
  draft: Draft;
  update: (k: AssumptionName, patch: Partial<DraftInput>) => void;
  promo: string;
  setPromo: (v: string) => void;
  target: string;
  setTarget: (v: string) => void;
  /** 제목 안 품목 고르기 (1/1 혜인): '[딸기 ▾] 목표 원가'. 없으면 이름만. */
  picker?: ReactNode;
  /** 단계 표시: 제목 바로 아래에 둬요 (1/1 혜인). */
  steps?: ReactNode;
}

export function TargetStep({ itemId, itemName, draft, update, promo, setPromo, target, setTarget, steps }: Props) {
  const [ad, setAd] = useState(() => localStorage.getItem(adKey(itemId)) ?? '');
  useEffect(() => {
    try {
      localStorage.setItem(adKey(itemId), ad);
    } catch {
      /* storage blocked */
    }
  }, [itemId, ad]);
  // 시세 참고 기준 달(be #53): MD가 고르기 전엔 서버 기본 달. 품목을 바꾸면 처음부터.
  const [ym, setYm] = useState<string | null>(null);
  // MD가 이 화면에서 입력 칸을 하나라도 건드렸는지: 건드렸으면 달을 바꿔도 판매가를 함부로 바꾸지 않아요(1/1 혜인).
  const touched = useRef(false);
  const monthChanged = useRef(false);
  const [notice, setNotice] = useState<{ ym: string | null; price: number } | null>(null);
  useEffect(() => {
    setYm(null);
    touched.current = false;
    monthChanged.current = false;
    setNotice(null);
  }, [itemId]);
  // 사이드 패널에서 값을 바꿔도 MD가 건드린 거예요.
  useEffect(() => {
    const on = () => {
      touched.current = true;
    };
    window.addEventListener(REVIEW_TOUCHED, on);
    return () => window.removeEventListener(REVIEW_TOUCHED, on);
  }, []);
  const upd = (k: AssumptionName, patch: Partial<DraftInput>) => {
    touched.current = true;
    update(k, patch);
  };
  const setTargetByMd = (v: string) => {
    touched.current = true;
    setTarget(v);
  };
  const res = useTargetPlan(itemId, draft, promo, ad, target, ym);
  const buy = res.state === 'ok' ? (res.data.regular?.max_purchase_price ?? null) : null;
  const tsim = useTargetSim(itemId, draft, target, buy);
  // 행사 계획 (1/1 혜인): 열면 비어 있는 칸을 시작값으로 채워요. 11번가는 한 번만 불러 아래 현황 표와 같이 써요.
  const pm = usePromoMarket(itemId);
  const disc = pm.state === 'ok' && pm.d.status === 'available' ? (pm.d.discount_pct?.median ?? null) : null;
  const [promoOpen, setPromoOpen] = useState(() => !!(promo || ad));
  const [promoSt, setPromoSt] = useState<{ promo: string | null; ad: string | null; disc: number | null; adBase: '행사가' | '정가' }>({ promo: null, ad: null, disc: null, adBase: '행사가' });
  useEffect(() => {
    setPromoOpen(!!(promo || ad));
    setPromoSt({ promo: null, ad: null, disc: null, adBase: '행사가' });
    // 품목이 바뀔 때만.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);
  const sp = /^\d+$/.test(draft.selling_price.value.trim()) ? Number(draft.selling_price.value) : null;
  const qty = /^\d+(\.\d+)?$/.test(draft.quantity.value.trim()) ? Number(draft.quantity.value) : null;
  useEffect(() => {
    if (!promoOpen) return;
    let p = promo;
    if (promo.trim() === '') {
      const v = promoStart(sp, disc);
      if (v !== null) {
        p = String(v);
        setPromo(p);
        setPromoSt((x) => ({ ...x, promo: p, disc }));
      }
    }
    if (ad.trim() === '') {
      // 행사가가 없으면(11번가 값이 없을 때) 정가로 셈해요.
      const pp = /^\d+$/.test(p) ? Number(p) : null;
      const a = adStart(pp ?? sp, qty);
      if (a !== null) {
        setAd(String(a));
        setPromoSt((x) => ({ ...x, ad: String(a), adBase: pp !== null ? '행사가' : '정가' }));
      }
    }
    // 열었을 때, 그리고 열린 채로 11번가 값이 늦게 왔을 때.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promoOpen, disc]);
  const [costOpen, setCostOpen] = useState(false);
  const { onset, item } = useItemFacts(itemId);
  const p = res.state === 'ok' ? res.data : null;
  // 시장 요약은 입력을 고치는 동안에도 그대로 두어요(품목이 바뀔 때만 새로).
  const [ov, setOv] = useState<{ id: string; v: MarketOverview } | null>(null);
  useEffect(() => {
    if (p?.overview) setOv({ id: p.item_id, v: p.overview });
  }, [p]);
  const o = ov?.id === itemId ? ov.v : null;
  // 개·포기 단위 7개 품목: 판매가 시작값 = 기준 달 도매가 × 유통실태 소매 마크업 (1/1 혜인).
  const mkRow = markupStart(itemId, o?.ym ?? o?.wholesale_latest?.ym ?? null);
  const baseUnit = p?.base_unit ?? (itemId === 'F02' ? 'count' : 'kg');
  const u = unitWord(baseUnit);
  // 새 시세가 오면(품목을 열었을 때·달을 바꿨을 때) 판매가 시작값을 채우거나, MD 값이면 안내만 해요.
  const price = startPrice(o, baseUnit, mkRow && o ? mkRow.markup : null);
  const oKey = o ? `${itemId}|${o.ym ?? o.retail?.ym ?? ''}|${price ?? ''}` : '';
  useEffect(() => {
    if (!oKey) return;
    setMarketHint(itemId, { price, wholesale: o?.wholesale_latest?.price ?? null, month: ymLabel(o?.ym ?? o?.retail?.ym) });
    const act = monthAction({ price, selling: draft.selling_price, touched: touched.current, monthChanged: monthChanged.current });
    if (act === 'fill' && price !== null) {
      update('selling_price', { value: String(price), start: true });
      setNotice(null);
    } else if (act === 'notice' && price !== null) setNotice({ ym: o?.ym ?? o?.retail?.ym ?? null, price });
    monthChanged.current = false;
    // oKey covers the item, the month and the price.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oKey]);
  // 목표 마진 시작값: KAMIS 유통실태 소매상 이윤 + 감모 (1/1 혜인). 비었을 때만 채우고, 시작값 그대로이고
  // MD가 아무것도 안 건드렸으면 달(작형)이 바뀔 때 따라 바꿔요. MD가 고친 값은 그대로 둬요.
  const [targetStart, setTargetStartState] = useState(() => loadTargetStart(itemId));
  const mRows = MARGIN_REF[itemId] ?? (MARGIN_REF_PROXY[itemId] ? [MARGIN_REF_PROXY[itemId]] : []);
  const mRow = marginStart(itemId, o?.ym ?? o?.retail?.ym ?? null);
  const mKey = mRow && (mRows.length === 1 || o) ? `${itemId}|${mRow.name}` : '';
  useEffect(() => {
    const start = loadTargetStart(itemId);
    setTargetStartState(start);
    if (!mKey || !mRow) return;
    const v = String(mRow.pct);
    const cur = target.trim();
    if (cur === '' || (cur === start && cur !== v && !touched.current)) {
      setTarget(v);
      saveTargetStart(itemId, v);
      setTargetStartState(v);
    }
    // mKey covers the item and the crop season.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mKey]);
  const targetIsStart = targetStart !== '' && target.trim() === targetStart;
  // 초도 물량 시작값: KAMIS 소매상 한 번 입고량, 없으면 한 상자 양 × 50상자 (1/1 혜인). 규칙은 목표 마진과 같아요.
  const qStart = qtyStart(itemId, o?.ym ?? o?.retail?.ym ?? null, draft.units_per_box.value);
  const qNeedsMonth = (QTY_REF[itemId]?.length ?? 0) > 1;
  const qKey = qStart && (!qNeedsMonth || o) ? `${itemId}|${qStart.kind}|${qStart.value}` : '';
  useEffect(() => {
    if (!qKey || !qStart) return;
    const cur = draft.quantity.value.trim();
    const v = String(qStart.value);
    if (cur === '' || (draft.quantity.start && cur !== v && !touched.current)) update('quantity', { value: v, start: true });
    // qKey covers the item, the crop season and the box size.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qKey]);
  const [refOpen, setRefOpen] = useState(false);
  const stale = monthNote(o, ym !== null);
  const monthOf = (m: string | null | undefined) => (m ? ymLabel(m) : '최신 달');
  const tm = target.trim();
  const season = item?.shipping_season;
  const seasonText =
    season?.season_type === 'year_round'
      ? '연중 출하'
      : season?.season_start_month && season.season_end_month
        ? `출하 ${season.season_start_month}~${season.season_end_month}월`
        : null;

  return (
    <>
      <div className="ts-head">
        {/* 1/2 혜인: 품목 이름은 화면 제목 '[품목 ⌄] 도입 검토'로 옮기고 단계 제목 줄은 뺐어요. 단계 이름은 단계 표시에 있어요. */}
        {steps}
      </div>

      <section className="ts-mkt ts-flat" aria-label="시세 먼저 확인하기">
        <div className="ts-mkt__head">
          <h2>시세 먼저 확인하기</h2>
          {o?.months && o.months.length > 0 && (
            <select
              className="ts-month"
              aria-label="시세 기준 달"
              value={o.ym ?? ''}
              onChange={(e) => {
                monthChanged.current = true;
                setYm(e.target.value || null);
              }}
            >
              {[...o.months].sort().reverse().map((m) => (
                <option key={m} value={m}>
                  {ymLabel(m)}
                </option>
              ))}
            </select>
          )}
          <span>KAMIS 공개 가격 · 실제 매입 원가·온라인 판매가와 다를 수 있어요</span>
        </div>
        {stale && <p className="ts-month-note">{stale}</p>}
        <KpiBoard
          cells={[
            {
              label: `도매가 (${monthOf(o?.wholesale_latest?.ym)})`,
              value: o?.wholesale_latest ? `${won(Math.round(o.wholesale_latest.price))}/${u}` : '-',
              foot: 'KAMIS 도매 월평균',
            },
            {
              label: '도매가 24개월 범위',
              value:
                o?.wholesale_range?.min_price != null && o.wholesale_range.max_price != null
                  ? `${num(Math.round(o.wholesale_range.min_price))}~\u200b${num(Math.round(o.wholesale_range.max_price))}원`
                  : '-',
              foot: o?.wholesale_range ? `최저 ${o.wholesale_range.min_ym ?? '-'} · 최고 ${o.wholesale_range.max_ym ?? '-'}` : null,
            },
            {
              label: `대형마트 판매가 (${monthOf(o?.retail?.ym)})`,
              value: o?.retail ? `${won(Math.round(o.retail.price))}/${o.retail.unit ?? u}` : '-',
              foot: 'KAMIS 소매',
            },
            { label: '시즌', value: seasonText ?? '-', foot: onset ? `관심은 ${onsetText(onset.week, onset.year)}쯤부터` : null },
          ]}
        />
      </section>

      <section className="ts-set" aria-labelledby="ts-set-title">
        <div className="ts-set__head">
          <h2 id="ts-set-title">목표 원가 설정</h2>
        </div>
      <div className="ts-wrap">
        <section aria-label="목표 원가 입력" className="ts-in">
          <Num label={`판매가 (정가)${draft.selling_price.start ? ' · 시세 시작값' : ''}`} unit={`원/${u}`} value={draft.selling_price.value} onChange={(v) => upd('selling_price', { value: v })} />
          {draft.selling_price.start &&
            (mkRow && o?.wholesale_latest ? (
              <StartNote>
                {monthOf(o.wholesale_latest.ym ?? o.ym)} KAMIS 도매가 {won(Math.round(o.wholesale_latest.price))}/{u}의 {mkRow.markup}배예요. 소매상이 도매가에 붙여 파는 비율이에요.{' '}
                <button type="button" className="as-link" onClick={() => setRefOpen(true)}>
                  참고표
                </button>
              </StartNote>
            ) : (
              <StartNote>{monthOf(o?.retail?.ym)} KAMIS 대형마트 판매가예요.</StartNote>
            ))}
          {notice && (
            <StartNote ask>
              기준 달을 {monthOf(notice.ym)}로 바꿨어요. 입력값은 그대로예요.{' '}
              <button
                type="button"
                className="as-link"
                onClick={() => {
                  update('selling_price', { value: String(notice.price), start: true });
                  setNotice(null);
                }}
              >
                {monthOf(notice.ym)} 시세 {josa(won(notice.price), '으로', '로')} 바꾸기
              </button>
            </StartNote>
          )}
          <Num label={`목표 마진 (회사 기준, 다음에도 써요)${targetIsStart ? ' · 유통실태 시작값' : ''}`} unit="%" value={target} onChange={setTargetByMd} decimal />
          {targetIsStart && mRow && (
            <StartNote>
              {mRow.proxy
                ? `KAMIS 유통실태 조사가 없어 조사 품목 ${MARGIN_PROXY_N}개 시작값의 중앙값이에요.`
                : `KAMIS ${mRow.year} 유통실태 ${mRow.name} 소매상 이윤 ${pctText(mRow.profit)}% + 감모 ${pctText(mRow.loss)}%예요.`}{' '}
              <button type="button" className="as-link" aria-haspopup="dialog" onClick={() => setRefOpen(true)}>
                참고표
              </button>
            </StartNote>
          )}
          
          <Num label={`초도 물량${draft.quantity.start ? ' · 시작값' : ''}`} unit={u} value={draft.quantity.value} onChange={(v) => upd('quantity', { value: v })} />
          {draft.quantity.start && qStart && (
            <StartNote>
              {qStart.kind === 'kamis'
                ? `KAMIS ${qStart.row.year} 유통실태 ${qStart.row.name} 소매상 한 번 입고량이에요.`
                : `한 상자 ${comma(String(qStart.box))}${u} × ${QTY_BOXES}상자예요.`}{' '}
              <button type="button" className="as-link" aria-haspopup="dialog" onClick={() => setRefOpen(true)}>
                참고표
              </button>
            </StartNote>
          )}
          {refOpen && <MarginTable current={mRow?.name ?? null} qtyNow={qStart?.kind === 'kamis' ? qStart.row.name : null} markupNow={mkRow?.name ?? null} onClose={() => setRefOpen(false)} />}
          <div className="ts-cost">
            <span>
              <b>비용</b> 수수료 {draft.commission_pct.value || '-'}% · 배송·포장 {comma(draft.shipping_cost.value || '-')}원 + {comma(draft.packaging_cost.value || '-')}원 / 상자(
              {draft.units_per_box.value || '-'}
              {u}
              {draft.units_per_box.start && <span className="cost-start"> · 시작값</span>}){draft.fixed_cost.value && draft.fixed_cost.value !== '0' ? ` · 고정비 ${comma(draft.fixed_cost.value)}원` : ''}
            </span>
            <button type="button" className="as-link" aria-expanded={costOpen} onClick={() => setCostOpen((v) => !v)}>
              {costOpen ? '닫기' : '바꾸기'}
            </button>
          </div>
          {costOpen && (
            <div className="ts-costedit">
              <Num label="수수료" unit="%" value={draft.commission_pct.value} onChange={(v) => upd('commission_pct', { value: v })} decimal />
              <Num label={`한 상자 양${draft.units_per_box.start ? ' · 시작값' : ''}`} unit={u} value={draft.units_per_box.value} onChange={(v) => upd('units_per_box', { value: v })} />
              <Num label="배송비" unit="원/상자" value={draft.shipping_cost.value} onChange={(v) => upd('shipping_cost', { value: v })} />
              <Num label="포장비" unit="원/상자" value={draft.packaging_cost.value} onChange={(v) => upd('packaging_cost', { value: v })} />
              <Num label="고정비 (아는 경우만)" unit="원" value={draft.fixed_cost.value} onChange={(v) => upd('fixed_cost', { value: v })} />
              {/* '이 단가로 계산해 보기'와 같은 경고 (1/1 혜인: 계산 화면에만 있던 것을 여기도) */}
              {draft.units_per_box.value.trim() === '' ? (
                <p className="sim-warn">한 상자 양이 비어서 배송비·포장비는 계산에 빠졌어요.</p>
              ) : (
                draft.units_per_box.start && <p className="sim-warn">상자 크기에 따라 배송·포장비가 크게 달라져요. 실제 상자 양으로 바꿔 주세요.</p>
              )}
              {(draft.commission_pct.start || draft.shipping_cost.start || draft.units_per_box.start) && (
                <p className="ts-hint">
                  시작값이에요{draft.commission_pct.start ? ' · 수수료는 공정위 온라인몰 평균' : ''}
                  {draft.shipping_cost.start ? ' · 배송비는 우체국 창구 요금이라 회사 계약 요금보다 비쌀 수 있어요' : ''}. 회사 값으로 바꿔 주세요.
                </p>
              )}
            </div>
          )}
          <details className="ts-promo" open={promoOpen} onToggle={(e) => setPromoOpen((e.currentTarget as HTMLDetailsElement).open)}>
            <summary>행사 계획 (선택)</summary>
            <Num label={`행사가${promoSt.promo !== null && promo === promoSt.promo ? ' · 시작값' : ''}`} unit={`원/${u}`} value={promo} onChange={setPromo} />
            {promoSt.promo !== null && promo === promoSt.promo && promoSt.disc !== null ? (
              <StartNote>지금 11번가에서 파는 같은 품목 할인율 중간값 {num(promoSt.disc)}%를 정가에 적용했어요.</StartNote>
            ) : (
              promoOpen &&
              promo.trim() === '' &&
              disc === null && <StartNote>{pm.state === 'loading' ? '11번가 할인율을 불러오는 중이에요.' : '11번가 할인율이 없어 비워 뒀어요.'}</StartNote>
            )}
            <Num label={`행사 광고비 (배너·입점비)${promoSt.ad !== null && ad === promoSt.ad ? ' · 시작값' : ''}`} unit="원" value={ad} onChange={setAd} placeholder="예: 300,000" />
            {promoSt.ad !== null && ad === promoSt.ad && (
              <StartNote>
                행사 매출({promoSt.adBase} × 초도 물량)의 {PROMO_AD_PCT}%예요. 공정위 2025 실태조사의 온라인몰 판매촉진비 비중이에요.
              </StartNote>
            )}
            <a className="ts-promo__ref" href="#ts-promo-ref">
              11번가 할인 현황 보기 ↓
            </a>
          </details>
        </section>

        <section aria-label="결과" className="ts-out">
          <div className="ts-card ts-card--main ts-flat">
            {/* 12/31 혜인: '결과 · 목표 마진 n% 기준' 작은 줄은 큰 숫자 카드 제목과 합쳤어요 */}
            {res.state === 'error' ? (
              <p className="ts-err">{res.message}</p>
            ) : p?.status === 'na' || !p?.regular ? (
              <p className="ts-muted">{p?.na_reason ?? (tm ? '계산하는 중…' : '판매가와 목표 마진을 넣으면 목표 원가가 나와요.')}</p>
            ) : (
              <>
                <div className="ts-tiles">
                  <Tile
                    tag="정가로 팔 때"
                    cond={`정가 ${num(p.regular.selling_price)}원 · 목표 마진 ${tm}%`}
                    info={FORMULA}
                    plan={p.regular}
                    u={u}
                    sub={
                      // 1/1 혜인: 아래 'KAMIS 도매가 24개월과 비교'가 같은 문장을 보여 주면 여기서는 빼요(중복).
                      !tsim?.kamis_history && p.market?.status === 'available'
                        ? // 선진 리뷰 12/31 01:45 2번: 서버 notes `kamis_history` 문장을 비교 줄 바로 아래에(main #194 민지 부탁).
                          [
                            `최근 24개월 중 ${p.market.months_lower}개월은 도매가가 이보다 낮았어요 (KAMIS 값 있는 ${p.market.months_with_price}개월 기준).`,
                            p.notes?.find((n) => n.key === 'kamis_history')?.text,
                          ]
                            .filter(Boolean)
                            .join(' ')
                        : null
                    }
                  />
                  {p.promo && (
                    <Tile
                      green
                      tag="행사가로 팔 때"
                      cond={`행사가 ${num(p.promo.selling_price)}원 · 목표 마진 ${tm}%`}
                      info={PROMO_FORMULA}
                      plan={p.promo}
                      u={u}
                      gap={p.promo_gap}
                    />
                  )}
                </div>
              </>
            )}
          </div>
          {/* 1/2 혜인: 오른쪽 칸에 목표 원가로 살 때의 24개월 비교·매입가별 이익·판매가 구성 */}
          {tsim && (
            <div className="ts-atbuy ts-atbuy--side">
              {/* 1/2 혜인: MD가 먼저 볼 순서 — 시세로 살 수 있나 → 얼마 남나·흔들리면 → 판매가가 어디에 쓰이나 */}
              <KamisHistoryStrip sim={tsim} mineLabel="목표 원가" compact heading="시세로 목표 원가 점검하기" />
              <CostRangeRows sim={tsim} mineLabel="목표 원가" compact />
              {tsim.unit_breakdown && (
              <UnitBar sim={tsim} b={tsim.unit_breakdown} buyLabel="목표 원가" lead />
              )}
            </div>
          )}
        </section>
      </div>
      </section>

      <PromoMarket itemName={itemName} s={pm} />
      <NextBar itemId={itemId} status="목표 원가는 자동 저장돼요." next={{ step: 'suppliers', label: '공급사 찾기' }} />
    </>
  );
}

function Num({
  label,
  unit,
  value,
  onChange,
  hint,
  placeholder,
  decimal = false,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  placeholder?: string;
  decimal?: boolean;
}) {
  return (
    <label className="ts-f">
      <span>{label}</span>
      <div className="ts-box">
        <input
          inputMode={decimal ? 'decimal' : 'numeric'}
          autoComplete="off"
          placeholder={placeholder}
          value={decimal ? value : comma(value)}
          onChange={(e) => onChange(e.target.value.replace(/[,\s]/g, ''))}
        />
        <em>
          {unit}
          {hint ? ` (${hint})` : ''}
        </em>
      </div>
    </label>
  );
}

// 12/31 혜인: 공식 설명은 ⓘ 안으로
const FORMULA = '목표 원가 = 판매가 × (1 − 수수료 − 목표 마진) − 배송·포장비 − 고정비 ÷ 물량. 넣은 값으로 서버가 계산해요.';
// 선진 리뷰 12/31 01:45 3번: 행사 광고비도 물량으로 나눠 빼요(BUSINESS_ANALYTICS v0.20 §5.2.1).
const PROMO_FORMULA =
  '행사 목표 원가 = 행사가 × (1 − 수수료 − 목표 마진) − 배송·포장비 − (고정비 + 행사 광고비) ÷ 물량. 넣은 값으로 서버가 계산해요.';

/**
 * 목표 원가 카드 (1/2 혜인 가독성): 어떤 값으로 팔 때인지 태그 → 조건 한 줄 → 큰 숫자 "N원/kg 이하로 사는 게 좋아요" →
 * (행사) 정가 때와 차이 → 구분선 아래 "N원/kg 넘으면 손해예요". 숫자는 모두 서버 값(target-plan).
 */
function Tile({ tag, cond, plan, u, green = false, gap = null, sub = null, info }: { tag: string; cond: string; plan: TargetPlanPrice; u: string; green?: boolean; gap?: number | null; sub?: string | null; info?: string }) {
  return (
    <div className={`ts-tile${green ? ' ts-tile--green' : ''}`}>
      {info ? <InfoTitle as="p" className="ts-tile__tag" title={tag} label="목표 원가 계산식 보기" info={info} /> : <p className="ts-tile__tag">{tag}</p>}
      <p className="ts-tile__cond">{cond}</p>
      {plan.max_purchase_price === null ? (
        <>
          <strong>-</strong>
          {plan.na_reason && <small>{plan.na_reason}</small>}
        </>
      ) : (
        <p className="ts-tile__big">
          <strong>
            {num(plan.max_purchase_price)}
            <span className="ts-tile__u">원/{u}</span>
          </strong>{' '}
          이하로 사는 게 좋아요
        </p>
      )}
      {gap !== null && gap > 0 && <p className="ts-tile__gap">정가 때보다 {num(gap)}원 더 낮춰 사야 해요</p>}
      {plan.break_even_purchase_price !== null && (
        <p className="ts-tile__be">
          <b>
            {num(plan.break_even_purchase_price)}원/{u}
          </b>{' '}
          넘으면 <b>손해</b>예요
        </p>
      )}
      {sub && <small>{sub}</small>}
    </div>
  );
}

/** 입력 칸 아래 안내 한 줄: 앞에 민트색 느낌표 아이콘 (1/1 혜인). */
function StartNote({ children, ask }: { children: ReactNode; ask?: boolean }) {
  return (
    <p className={`ts-start-note${ask ? ' ts-start-note--ask' : ''}`} role={ask ? 'status' : undefined}>
      <svg className="ts-note-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <circle cx="8" cy="8" r="7" fill="currentColor" />
        <rect x="7.1" y="3.8" width="1.8" height="5.4" rx="0.9" fill="#fff" />
        <circle cx="8" cy="11.6" r="1.05" fill="#fff" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

/** 품목별 목표 마진 참고표 (KAMIS 유통실태, 소매상 이윤 + 감모). 팝업, X·Esc·바깥 누르면 닫혀요. */
function MarginTable({ current, qtyNow, markupNow, onClose }: { current: string | null; qtyNow: string | null; markupNow: string | null; onClose: () => void }) {
  const rows = Object.values(MARGIN_REF).flat();
  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="ts-modal" onClick={onClose}>
      <div className="ts-modal__box ts-margin-ref" role="dialog" aria-modal="true" aria-labelledby="ts-margin-ref-title" onClick={(e) => e.stopPropagation()}>
        <div className="ts-modal__head">
          <h3 id="ts-margin-ref-title">시작값 참고표</h3>
          <button ref={closeBtn} type="button" className="ts-modal__x" aria-label="닫기" onClick={onClose}>
            ×
          </button>
        </div>
        <h4>목표 마진</h4>
        <p className="ts-hint">도매시장에서 사서 파는 소매상 기준이에요. 시작값 = 이윤 + 감모(상하거나 줄어서 못 파는 손실), 소비자가격 대비 %.</p>
        <table>
          <thead>
            <tr>
              <th scope="col">품목</th>
              <th scope="col">이윤</th>
              <th scope="col">감모</th>
              <th scope="col">시작값</th>
              <th scope="col">조사</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.name} className={x.name === current ? 'is-now' : undefined}>
                <th scope="row">{x.name}</th>
                <td>
                  {pctText(x.profit)}
                  {x.range && x.range[0] !== x.range[1] ? (
                    <small>
                      {' '}
                      ({pctText(x.range[0])}~{pctText(x.range[1])})
                    </small>
                  ) : null}
                </td>
                <td>{pctText(x.loss)}</td>
                <td>
                  <b>{pctText(x.pct)}</b>
                </td>
                <td>{x.year}</td>
              </tr>
            ))}
            <tr className={current === '미나리' ? 'is-now' : undefined}>
              <th scope="row">미나리</th>
              <td>—</td>
              <td>—</td>
              <td>
                <b>{pctText(MARGIN_REF_PROXY.V02?.pct ?? NaN)}</b>
              </td>
              <td>중앙값</td>
            </tr>
          </tbody>
        </table>
        <h4>초도 물량</h4>
        <p className="ts-hint">같은 명세표에서 소매상이 도매시장에서 한 번에 실어 오는 양이에요(운송비 산출 근거, 실제 주문 기록은 아니에요). 없는 품목은 한 상자 양 × {QTY_BOXES}상자예요({QTY_BOXES}상자 = 아래 품목들을 상자로 바꾼 중앙값).</p>
        <table>
          <thead>
            <tr>
              <th scope="col">품목</th>
              <th scope="col">한 번 입고량</th>
              <th scope="col">보고서 근거</th>
              <th scope="col">조사</th>
            </tr>
          </thead>
          <tbody>
            {Object.values(QTY_REF)
              .flat()
              .map((x) => (
                <tr key={x.name} className={x.name === qtyNow ? 'is-now' : undefined}>
                  <th scope="row">{x.name}</th>
                  <td>
                    <b>
                      {comma(String(x.qty))}
                      {x.name === '수박' ? '개' : 'kg'}
                    </b>
                  </td>
                  <td>
                    <small>{x.basis}</small>
                  </td>
                  <td>{x.year}</td>
                </tr>
              ))}
          </tbody>
        </table>
        <p className="ts-hint">
          출처:{' '}
          <a href={MARGIN_SOURCE_URL} target="_blank" rel="noreferrer">
            KAMIS 품목별 유통실태
          </a>{' '}
          유통비용 명세표(도매시장 경유 경로). 경로가 여럿이면 중앙값, 괄호는 경로별 이윤 범위예요. 1주 안팎 조사라 해마다 달라요. 미나리는 조사가 없어 위 품목 시작값의 중앙값으로 대신했어요.
        </p>
        <h4>판매가: 도매가의 몇 배에 파는지</h4>
        <p className="ts-hint">대형마트 가격이 개·포기 단위라 1kg 판매가로 바로 쓸 수 없는 품목이에요. 시작값 = 기준 달 KAMIS 도매가(1kg) × 도매가 대비. 도매가 대비 = 위 명세표의 소매상 판매가격 ÷ 도매 경락가격, 도매시장에서 사 온 값에 소매상이 붙여 파는 비율이에요.</p>
        <table>
          <thead>
            <tr>
              <th scope="col">품목</th>
              <th scope="col">경락가격</th>
              <th scope="col">소매 판매가격</th>
              <th scope="col">도매가 대비</th>
              <th scope="col">조사</th>
            </tr>
          </thead>
          <tbody>
            {Object.values(MARKUP_REF)
              .flat()
              .map((x) => (
                <tr key={x.name} className={x.name === markupNow ? 'is-now' : undefined}>
                  <th scope="row">{x.name}</th>
                  <td>{comma(String(Math.round(x.auction)))}</td>
                  <td>{comma(String(Math.round(x.sell)))}</td>
                  <td>
                    <b>{x.markup}배</b>
                  </td>
                  <td>{x.year}</td>
                </tr>
              ))}
          </tbody>
        </table>
        <p className="ts-hint">경락가·판매가는 명세표 단위 그대로예요(과일 원/kg, 배추 원/포기, 무 원/개, 가을무 원/단). 비율이라 단위와 상관없어요.</p>
      </div>
    </div>
  );
}
