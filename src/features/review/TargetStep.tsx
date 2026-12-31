// ① 목표 원가 (캔버스 시안 Step1 그대로, main #202 §1·기획안 v5.6 §4.7). 왼쪽 입력 카드, 오른쪽 결과 카드 · 매입가 가격선 ·
// 행사 계획 참고 · 시장 근거 · 다음 단계. 숫자는 모두 서버 값(제안 API `POST /v1/simulations/target-plan`, 목업 응답)이고
// 화면은 놓기만 해요(CLAUDE.md). 입력은 ④ 견적 확인과 같은 draft를 써요(매입가만 ④에서 넣어요).
// 시안과 다른 점 (팀 결정): 행사는 % 칩 대신 원 단위 행사가(main #194, DESIGN v0.7.17), 네이버 광고 시세 카드 없음(약관,
// 민지 #194 12/29), "③에서 공급사 단가를 이 줄 위에 찍어 볼 수 있어요" 없음(그래프 개선안은 1번만, #194).
import { useEffect, useState } from 'react';
import { toHash } from '../../app/router';
import { ApiError, apiGet, apiPost } from '../../services/api/client';
import type { ItemApi } from '../../components/charts/apiTypes';
import type { AssumptionName, MarketOverview, TargetPlan, TargetPlanBody, TargetPlanPrice } from '../../services/api/simulationTypes';
import { toAssumptions, type Draft, type DraftInput } from './useSimulation';
import { num, unitWord, won } from './labels';
import { InfoTitle } from '../../components/common/InfoTitle';
import { PromoMarket } from './PromoMarket';
import { pieceUnit, RetailWeight } from './RetailWeight';
import { KpiBoard } from '../intel/Kpi';
import '../intel/intel.css';
import { isoWeekThursday, weekOfMonthLabel } from '../../components/charts/adapters';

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
function useTargetPlan(itemId: string, draft: Draft, promo: string, ad: string, target: string): PlanState {
  const [got, setGot] = useState<{ key: string; res: PlanState } | null>(null);
  const key = JSON.stringify([itemId, draft, promo, ad, target]);
  useEffect(() => {
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      const n = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : null);
      apiPost<TargetPlanBody>(
        '/simulations/target-plan',
        { item_id: itemId, assumptions: toAssumptions(draft, null, target), promo_price: n(promo), promo_ad_cost: n(ad) },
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
}

export function TargetStep({ itemId, itemName, draft, update, promo, setPromo, target, setTarget }: Props) {
  const [ad, setAd] = useState(() => localStorage.getItem(adKey(itemId)) ?? '');
  useEffect(() => {
    try {
      localStorage.setItem(adKey(itemId), ad);
    } catch {
      /* storage blocked */
    }
  }, [itemId, ad]);
  const res = useTargetPlan(itemId, draft, promo, ad, target);
  const [costOpen, setCostOpen] = useState(false);
  const { onset, item } = useItemFacts(itemId);
  const p = res.state === 'ok' ? res.data : null;
  // 시장 요약은 입력을 고치는 동안에도 그대로 두어요(품목이 바뀔 때만 새로).
  const [ov, setOv] = useState<{ id: string; v: MarketOverview } | null>(null);
  useEffect(() => {
    if (p?.overview) setOv({ id: p.item_id, v: p.overview });
  }, [p]);
  const o = ov?.id === itemId ? ov.v : null;
  const u = unitWord(p?.base_unit ?? (itemId === 'F02' ? 'count' : 'kg'));
  const piece = pieceUnit(o?.retail, u);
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
        <h1>
          {itemName} 목표 원가 <small className="ts-unit">1{u} 기준</small>
        </h1>
        <p>판매가와 목표 마진으로, 얼마 이하로 사야 하는지 정해요. ② 공급사 찾기와 ③ 매입 조건 비교에서 이 값을 기준으로 봐요.</p>
      </div>

      <section className="ts-mkt ts-flat" aria-label="시세 참고">
        <div className="ts-mkt__head">
          <h2>시세 참고</h2>
          <span>KAMIS 공개 가격 · 실제 매입 원가·온라인 판매가와 다를 수 있어요</span>
        </div>
        <KpiBoard
          cells={[
            {
              label: `도매가 (${o?.wholesale_latest?.ym ? `${o.wholesale_latest.ym.slice(5)}월` : '최신 달'})`,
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
              label: `대형마트 판매가 (${o?.retail?.ym ? `${o.retail.ym.slice(5)}월` : '최신 달'})`,
              value: o?.retail ? `${won(Math.round(o.retail.price))}/${o.retail.unit ?? u}` : '-',
              foot: 'KAMIS 소매',
            },
            { label: '시즌', value: seasonText ?? '-', foot: onset ? `관심은 ${onsetText(onset.week, onset.year)}쯤부터` : null },
          ]}
        />
        {piece && <RetailWeight key={itemId} itemId={itemId} piece={piece} />}
      </section>

      <section className="ts-set" aria-labelledby="ts-set-title">
        <div className="ts-set__head">
          <h2 id="ts-set-title">목표 원가 설정</h2>
        </div>
      <div className="ts-wrap">
        <section aria-label="목표 원가 입력" className="ts-in">
          <Num label="판매가 (정가)" unit={`원/${u}`} value={draft.selling_price.value} onChange={(v) => update('selling_price', { value: v })} />
          <Num label="목표 마진 (회사 기준, 다음에도 써요)" unit="%" value={target} onChange={setTarget} decimal />
          <Num label="초도 물량" unit={u} value={draft.quantity.value} onChange={(v) => update('quantity', { value: v })} />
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
              <Num label="수수료" unit="%" value={draft.commission_pct.value} onChange={(v) => update('commission_pct', { value: v })} decimal />
              <Num label={`한 상자 양${draft.units_per_box.start ? ' · 시작값' : ''}`} unit={u} value={draft.units_per_box.value} onChange={(v) => update('units_per_box', { value: v })} />
              <Num label="배송비" unit="원/상자" value={draft.shipping_cost.value} onChange={(v) => update('shipping_cost', { value: v })} />
              <Num label="포장비" unit="원/상자" value={draft.packaging_cost.value} onChange={(v) => update('packaging_cost', { value: v })} />
              <Num label="고정비 (아는 경우만)" unit="원" value={draft.fixed_cost.value} onChange={(v) => update('fixed_cost', { value: v })} />
              {(draft.commission_pct.start || draft.shipping_cost.start || draft.units_per_box.start) && (
                <p className="ts-hint">
                  시작값이에요{draft.commission_pct.start ? ' · 수수료는 공정위 온라인몰 평균' : ''}
                  {draft.shipping_cost.start ? ' · 배송비는 우체국 창구 요금이라 회사 계약 요금보다 비쌀 수 있어요' : ''}. 회사 값으로 바꿔 주세요.
                </p>
              )}
            </div>
          )}
          <details className="ts-promo" open={!!(promo || ad)}>
            <summary>행사 계획 (선택)</summary>
            <Num label="행사가" unit={`원/${u}`} value={promo} onChange={setPromo} />
            <Num label="행사 광고비 (배너·입점비)" unit="원" value={ad} onChange={setAd} placeholder="예: 300,000" />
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
                    title={`정가 ${num(p.regular.selling_price)}원 · 목표 마진 ${tm}%로 팔 때`}
                    info={FORMULA}
                    plan={p.regular}
                    u={u}
                    sub={
                      p.market?.status === 'available'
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
                      title={`행사가 ${num(p.promo.selling_price)}원 · 목표 마진 ${tm}%로 팔 때`}
                      info={PROMO_FORMULA}
                      plan={p.promo}
                      u={u}
                      sub={p.promo_gap === null ? null : `정가 때보다 ${num(p.promo_gap)}원 낮아요`}
                    />
                  )}
                </div>
                <PriceLine plan={p} u={u} />
              </>
            )}
            <div className="ts-next">
              <span>목표 원가는 자동 저장돼요.</span>
              <a className="ts-go" href={toHash('review', itemId, 'suppliers')}>
                ② 공급사 찾기 →
              </a>
            </div>
          </div>
        </section>
      </div>
      </section>

      <PromoMarket itemId={itemId} itemName={itemName} />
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

function Tile({ title, plan, u, green = false, sub = null, info }: { title: string; plan: TargetPlanPrice; u: string; green?: boolean; sub?: string | null; info?: string }) {
  return (
    <div className={`ts-tile${green ? ' ts-tile--green' : ''}`}>
      {info ? <InfoTitle as="p" className="ts-tile__t" title={title} label="목표 원가 계산식 보기" info={info} /> : <span>{title}</span>}
      <strong>{plan.max_purchase_price === null ? '-' : `${num(plan.max_purchase_price)}원/${u} 이하`}</strong>
      {plan.max_purchase_price === null && plan.na_reason && <small>{plan.na_reason}</small>}
      {sub && <small>{sub}</small>}
    </div>
  );
}

/**
 * 매입가 가격선: 목표 원가까지 = 목표 마진 지킴, 손익분기 매입가까지 = 마진 미달, 그 위 = 손해. 두 값은 서버 값이고, 눈금과
 * 칸 너비는 그 값을 줄 위에 놓는 그림일 뿐이에요.
 */
function PriceLine({ plan, u }: { plan: TargetPlan; u: string }) {
  const cand: Array<[string, TargetPlanPrice | null]> = [['정가', plan.regular], ['행사', plan.promo]];
  const rows = cand.filter((r): r is [string, TargetPlanPrice] => !!r[1] && r[1].max_purchase_price !== null && r[1].break_even_purchase_price !== null);
  if (!rows.length) return null;
  const vals = rows.flatMap(([, r]) => [r.max_purchase_price!, r.break_even_purchase_price!]);
  const lo = Math.floor((Math.min(...vals) * 0.6) / 1000) * 1000;
  const hi = Math.ceil((Math.max(...vals) * 1.15) / 1000) * 1000;
  const x = (v: number) => `${(((v - lo) / (hi - lo)) * 100).toFixed(2)}%`;
  const pctOf = (v: number) => ((v - lo) / (hi - lo)) * 100;
  return (
    <div className="ts-pline" aria-label="매입가 가격선">
      {/* 12/31 혜인: 눈금·손익분기 설명은 ⓘ 안으로 */}
      <InfoTitle
        as="h3"
        title="매입가별 마진"
        label="막대 읽는 법 보기"
        info={`눈금 ${num(lo)}~${num(hi)}원/${u}. 손익분기 매입가 = 판매가 − 수수료 − 배송·포장비, 이보다 비싸게 사면 팔수록 손해예요.`}
      />
      {rows.map(([name, r]) => {
        // 12/31 혜인: 칸이 좁으면 칸 안 글자를 빼고, 두 표시가 가까우면 둘째 줄로 내려 겹치지 않게
        const keepW = pctOf(r.max_purchase_price!);
        const shortW = pctOf(r.break_even_purchase_price!) - keepW;
        return (
        <div className="ts-line" key={name}>
          <span>
            {name} {num(r.selling_price)}원으로 팔 때
          </span>
          <div className="ts-bar" role="img" aria-label={`${name}: 목표 원가 ${won(r.max_purchase_price!)}, 손익분기 매입가 ${won(r.break_even_purchase_price!)}`}>
            <i className="keep" style={{ width: x(r.max_purchase_price!) }} title="목표 마진 지킴">
              {keepW >= 16 ? '목표 마진 지킴' : ''}
            </i>
            <i className="short" style={{ width: `calc(${x(r.break_even_purchase_price!)} - ${x(r.max_purchase_price!)})` }} title="마진 미달">
              {shortW >= 12 ? '마진 미달' : ''}
            </i>
            <i className="loss">손해</i>
          </div>
          {/* 12/31 혜인: 막대 아래는 ▲ 표시만, 숫자는 그 아래 큰 칸 두 개로 (가까운 값도 겹치지 않아요) */}
          <div className="ts-marks">
            <span className="ok" style={{ left: x(r.max_purchase_price!) }} aria-hidden="true">
              ▲
            </span>
            <span className="be" style={{ left: x(r.break_even_purchase_price!) }} aria-hidden="true">
              ▲
            </span>
          </div>
          <div className="ts-mnums">
            <div className="ok">
              <span>
                <i>▲</i> {name === '정가' ? '목표 원가' : `${name} 목표 원가`} · 목표 마진 지키는 최고 매입가
              </span>
              <b>
                {num(r.max_purchase_price!)}원<small>/{u}</small>
              </b>
            </div>
            <div className="be">
              <span>
                <i>▲</i> 손익분기 매입가 · 이보다 비싸면 손해
              </span>
              <b>
                {num(r.break_even_purchase_price!)}원<small>/{u}</small>
              </b>
            </div>
          </div>
          {(keepW < 16 || shortW < 12) && (
            <p className="ts-legend">
              <i className="keep" /> 목표 마진 지킴 <i className="short" /> 마진 미달 <i className="loss" /> 손해
            </p>
          )}
        </div>
        );
      })}
    </div>
  );
}
