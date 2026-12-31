// ③ 매입 조건 비교 (캔버스 시안 Step3b). ②에서 가져온 공급사를 나란히 놓고 공급사별 견적 요청서를 써요.
// 칸마다 POST /v1/simulations를 한 번씩(행사가가 있으면 한 번 더) 불러 서버 값만 보여 줘요. 어느 곳이 좋은지 추천하지 않아요.
// 메일은 한 곳씩, 메일 앱의 받는 칸에만 넣어요(주소를 화면에 보여 주지 않음). 보내기는 MD가 해요.
import { useState } from 'react';
import { toHash } from '../../app/router';
import type { Simulation } from '../../services/api/simulationTypes';
import { ASK_TERMS, openMail, priceOf, SHIP_EXTRA_NOTE, shipExtra, simWait, slotOf, sourceOf, useFlow, usePlan, useSims, type Pick, type SimAsk } from './flow';
import { PALETTE, PALETTE_SOFT } from '../../components/charts/theme';
import type { CSSProperties } from 'react';
import { num, pct, unitWord, won, wonMan } from './labels';
import type { FlowProps } from './SuppliersStep';
import { goLogin, useLogin } from '../auth/mockLogin';

const EMAIL_NOTE = '공정위 통신판매사업자 신고 주소예요. 지금 쓰지 않는 주소일 수 있어요.';

/** 마진율 칸. 배송비가 별도인 견적은 충족·미달 대신 `SHIP_EXTRA_NOTE`를 붙이고 색을 빼요(서버 마진에 배송비가 없어요). */
function Margin({ s, target, wait, extraShip }: { s: Simulation | undefined; target: string; wait: string | null; extraShip: boolean }) {
  if (!s || s.net_margin_pct === null) return <span className="ts-muted">{s ? '-' : (wait ?? '계산 중…')}</span>;
  if (extraShip) {
    return (
      <span>
        {pct(s.net_margin_pct)} <span className="ts-muted">· {SHIP_EXTRA_NOTE}</span>
      </span>
    );
  }
  const gap = s.target_margin?.purchase_price_gap ?? null;
  const ok = gap !== null && gap <= 0;
  return (
    <span className={ok ? 'ok' : gap === null ? '' : 'no'}>
      {pct(s.net_margin_pct)}
      {gap !== null && target ? (ok ? ' 목표 마진 충족' : ' 목표 마진 미달') : ''}
    </span>
  );
}

const be = (s: Simulation | undefined, u: string) =>
  s?.break_even_qty != null ? `${num(s.break_even_qty)}${u} (${pct(s.break_even_rate_pct ?? 0)})` : s ? '다 팔아도 손해' : '…';

export function CompareStep({ itemId, itemName, draft, promo, target }: FlowProps) {
  const { plan } = usePlan(itemId, draft, promo, target);
  const [flow, change] = useFlow(itemId);
  const [copied, setCopied] = useState<string | null>(null);
  const [mailMsg, setMailMsg] = useState<Record<string, string>>({});
  const loggedIn = useLogin();
  const u = unitWord(plan?.base_unit ?? 'kg');
  const max = plan?.regular?.max_purchase_price ?? null;
  const hasPromo = promo.trim() !== '' && !!plan?.promo;
  const qty = draft.quantity.value ? `${num(Number(draft.quantity.value))}${u}` : '-';

  const cols: Array<Pick & { cur: number; alt?: boolean; qty?: string }> = flow.picks
    .filter((p) => priceOf(p, flow) !== null)
    .map((p) => ({ ...p, cur: priceOf(p, flow) as number }));
  const altBase = flow.alt ? cols.find((c) => c.id === flow.alt?.id) : undefined;
  const altPrice = flow.alt && /^\d+$/.test(flow.alt.price.trim()) ? Number(flow.alt.price) : null;
  const altQty = flow.alt?.qty && /^\d+$/.test(flow.alt.qty.trim()) ? flow.alt.qty.trim() : undefined;
  if (altBase && (altPrice !== null || altQty))
    cols.push({ ...altBase, id: `${altBase.id}-alt`, cur: altPrice ?? altBase.cur, alt: true, qty: altQty });
  const altLabel = [altPrice !== null ? '단가' : null, altQty ? '물량' : null].filter(Boolean).join('·');

  const asks: SimAsk[] = cols.flatMap((c) => [
    { key: c.id, price: c.cur, qty: c.qty },
    ...(hasPromo ? [{ key: `${c.id}:promo`, price: c.cur, selling: promo, qty: c.qty }] : []),
  ]);
  const simSt = useSims(itemId, draft, target, asks);
  const sims = simSt.sims;
  const termsOf = (c: { id: string; alt?: boolean }) => flow.quotes[c.alt ? c.id.replace(/-alt$/, '') : c.id]?.terms;

  // 12/31 혜인: 목표 원가는 요청서에 넣지 않아요(기획안 v5.6 4-9: 낼 수 있는 가격을 먼저 알리게 돼요). KAMIS 비교 문장도 목표 원가가 드러나서 뺐어요.
  const letter = (c: (typeof cols)[number]) => {
    const intro =
      c.source === 'own'
        ? `지난번 ${won(c.cur)}/${u}에 거래한 ${itemName} 건으로 연락드립니다. 이번 시즌 초도 물량 ${qty} 기준으로 견적 부탁드립니다.`
        : `온라인도매시장에 올리신 ${itemName} ${won(c.cur)}/${u} 보고 연락드립니다. 초도 물량 ${qty} 기준으로 견적 부탁드립니다.`;
    const promoLine = hasPromo ? ' 행사를 진행하면 판촉비 분담이 가능할지도 알려 주세요.' : ''; // 행사가 금액은 알리지 않아요(fe #94 선진 리뷰)
    return `${intro}${promoLine} 단가의 부가세·배송비 포함 여부와 ${ASK_TERMS}도 함께 알려 주세요.`;
  };
  const real = cols.filter((c) => !c.alt);
  // 12/31 혜인: 후보 비교 표처럼 공급사마다 색 열 (색은 고른 자리 slot을 따라가요, 조건 바꿔 본 열은 같은 공급사 색을 옅게)
  const colCls = (c: (typeof cols)[number]) => `rv-col${c.alt ? ' alt' : ''}`;
  const colSty = (c: (typeof cols)[number]): CSSProperties => {
    const base = flow.picks.find((p) => p.id === c.id.replace(/-alt$/, ''));
    const i = base ? slotOf(base, flow.picks) : 0;
    return { ['--c' as string]: PALETTE[i], ['--c-soft' as string]: PALETTE_SOFT[i] } as CSSProperties;
  };

  return (
    <>
      <div className="ts-head">
        <h1>{itemName} 매입 조건 비교</h1>
      </div>

      {/* 12/31 혜인: 내가 정한 기준을 KPI 칸으로 (인텔처럼 소제목+구분선) */}
      <section className="rv-sec" aria-label="내가 정한 기준">
        <h2 className="rv-sec__title">
          내가 정한 기준
          <a className="rv-sec__link" href={toHash('review', itemId, 'target')}>
            ①에서 바꾸기
          </a>
        </h2>
        <div className="sim-kpis rv-kpis">
          <div>
            <span>판매가</span>
            <b>{draft.selling_price.value ? `${won(Number(draft.selling_price.value))}/${u}` : '-'}</b>
          </div>
          <div>
            <span>목표 마진</span>
            <b>{target ? `${target}%` : '-'}</b>
          </div>
          <div>
            <span>목표 원가 (살 수 있는 최고 매입가)</span>
            <b>{max !== null ? `${won(max)}/${u}` : '-'}</b>
          </div>
          <div>
            <span>비용</span>
            <b className="rv-kpis__small">
              수수료 {draft.commission_pct.value || '-'}%
              <br />
              배송·포장 {draft.shipping_cost.value ? num(Number(draft.shipping_cost.value)) : '-'}+{draft.packaging_cost.value ? num(Number(draft.packaging_cost.value)) : '-'}원 · 상자 {draft.units_per_box.value || '-'}
              {u}
            </b>
          </div>
        </div>
      </section>

      <section className="rv-sec" aria-label="공급사 비교">
        <h2 className="rv-sec__title">공급사 비교</h2>
      {cols.length === 0 ? (
        <section className="fl-box">
          <p className="ts-muted">아직 비교할 공급사가 없어요. ②에서 [이 등록 단가로 비교]를 누르거나 지난 단가를 넣은 거래처를 추가해 주세요.</p>
          <a className="btn fl-self" href={toHash('review', itemId, 'suppliers')}>
            ② 공급사 찾기로
          </a>
        </section>
      ) : (
        <div className="rv-table">
          <div className="fl-scroll">
            <table className="fl-table fl-cmp">
              <thead>
                <tr>
                  <th>1{u} 기준</th>
                  {cols.map((c) => (
                    <th key={c.id} className={colCls(c)} style={colSty(c)}>
                      {c.alt ? `${c.name} ${altLabel} 조정` : c.name}
                      {c.source === 'own' && !c.alt ? ' (기존 거래처)' : ''}
                      <br />
                      <span className={`fl-src ${c.alt ? 'alt' : flow.quotes[c.id] ? 'quote' : c.source}`}>
                        {c.alt ? `바꿔 본 조건${c.qty ? ` · 물량 ${num(Number(c.qty))}${u}` : ''}` : sourceOf(c, flow)}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>조건</th>
                  {cols.map((c) => (
                    <td key={c.id} className={colCls(c)} style={colSty(c)}>
                      {won(c.cur)} × {qty}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th>마진율 (목표 {target || '-'}%)</th>
                  {cols.map((c) => (
                    <td key={c.id} className={colCls(c)} style={colSty(c)}>
                      <Margin s={sims[c.id]} target={target} wait={simWait(simSt, c.id)} extraShip={shipExtra(termsOf(c))} />
                    </td>
                  ))}
                </tr>
                <tr>
                  <th>목표 원가와의 차이</th>
                  {cols.map((c) => {
                    const g = sims[c.id]?.target_margin?.purchase_price_gap;
                    return (
                      <td key={c.id} className={colCls(c)} style={colSty(c)}>
                        {g == null ? '—' : `${g > 0 ? '+' : ''}${won(g)}`}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th>총 매입</th>
                  {cols.map((c) => (
                    <td key={c.id} className={colCls(c)} style={colSty(c)}>
                      {sims[c.id]?.order_amount != null ? wonMan(sims[c.id]?.order_amount as number) : '…'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th>손익분기 물량</th>
                  {cols.map((c) => (
                    <td key={c.id} className={colCls(c)} style={colSty(c)}>
                      {be(sims[c.id], u)}
                    </td>
                  ))}
                </tr>
                {hasPromo && (
                  <tr className="promo">
                    <th>
                      ① 행사가일 때
                      <br />
                      <span className="ts-muted">행사가 {won(Number(promo))}</span>
                    </th>
                    {cols.map((c) => (
                      <td key={c.id} className={colCls(c)} style={colSty(c)}>
                        <Margin s={sims[`${c.id}:promo`]} target={target} wait={simWait(simSt, `${c.id}:promo`)} extraShip={shipExtra(termsOf(c))} />
                        <br />
                        <span className="ts-muted">손익분기 {be(sims[`${c.id}:promo`], u)}</span>
                      </td>
                    ))}
                  </tr>
                )}
                {hasPromo && (
                  <tr className="promo">
                    <th>
                      판촉비 분담
                      <br />
                      <span className="ts-muted">공급사마다 다른 조건</span>
                    </th>
                    {cols.map((c) => {
                      const q = flow.quotes[c.alt ? c.id.replace(/-alt$/, '') : c.id];
                      return (
                        <td key={c.id} className={colCls(c)} style={colSty(c)}>
                          {q?.promoShare ? q.promoShare : <span className="ts-muted">{c.alt ? '답 오면 반영' : '견적 요청서에서 물어봐요'}</span>}
                        </td>
                      );
                    })}
                  </tr>
                )}
                <tr>
                  <th>손익 계산</th>
                  {cols.map((c) => (
                    <td key={c.id} className={colCls(c)} style={colSty(c)}>
                      <a
                        className="btn fl-sm"
                        href={toHash('review', itemId, 'detail')}
                        onClick={() => change((f) => ({ ...f, detail: c.alt ? `${c.id.replace(/-alt$/, '')}@${c.cur}` : c.id }))}
                      >
                        이 단가로 계산해 보기 →
                      </a>
                    </td>
                  ))}
                </tr>
                {/* 12/31 혜인: 같은 단가라도 부가세·배송비 포함 여부로 실제 원가가 달라져요 */}
                <tr>
                  <th>가격 조건</th>
                  {cols.map((c) => {
                    const q = flow.quotes[c.alt ? c.id.replace(/-alt$/, '') : c.id];
                    return (
                      <td key={c.id} className={colCls(c)} style={colSty(c)}>
                        {q?.terms ? q.terms : <span className="ts-muted">{q ? '견적에 없음 · 확인 필요' : '견적 요청 메일에서 물어봐요'}</span>}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th>품질·신선도</th>
                  {cols.map((c) => {
                    const q = flow.quotes[c.alt ? c.id.replace(/-alt$/, '') : c.id];
                    return (
                      <td key={c.id} className={colCls(c)} style={colSty(c)}>
                        {q ? `${q.grade || '-'} · ${q.shelf || '-'}` : <span className="ts-muted">견적 요청 메일에서 물어봐요</span>}
                      </td>
                    );
                  })}
                </tr>
                {/* 12/31 혜인: 견적 요청은 표 안에서 바로 (문구 보기 구역 대신). 메일 주소가 없으면 문구 복사만 */}
                <tr className="fl-ask-row">
                  <th>견적 요청</th>
                  {cols.map((c) => {
                    if (c.alt) return <td key={c.id} className={colCls(c)} style={colSty(c)} />;
                    const text = letter(c);
                    return (
                      <td key={c.id} className={colCls(c)} style={colSty(c)}>
                        {c.hasEmail ? (
                          <button
                            type="button"
                            className="btn primary fl-sm"
                            title="내 메일 앱이 제목·본문이 채워진 채로 열려요. 보내기는 직접 눌러요."
                            onClick={async () => {
                              if (!loggedIn) return goLogin('supplier');
                              const m = await openMail(itemId, c.name, `${itemName} 견적 문의`, text);
                              setMailMsg((x) => ({ ...x, [c.id]: m ?? '' }));
                            }}
                          >
                            {loggedIn ? '✉ 메일 앱에서 열기' : '✉ 메일 앱에서 열기 · 로그인'}
                          </button>
                        ) : (
                          <>
                            <span className="ts-muted fl-nomail">메일 정보 없음</span>
                            <button
                              type="button"
                              className="btn fl-sm"
                              onClick={() => {
                                void navigator.clipboard?.writeText(text);
                                setCopied(c.id);
                              }}
                            >
                              {copied === c.id ? '복사했어요' : '문구 복사'}
                            </button>
                          </>
                        )}
                        {mailMsg[c.id] && <p className="ts-err">{mailMsg[c.id]}</p>}
                        {/* 12/31 혜인: 요청 보냄 표시도 공급사 칸마다 (보내기는 직접, 표시만 남겨요) */}
                        <label className="fl-sent" title="보내기는 직접 해요. 표시하면 첫 화면 '이어서 할 일'에 '견적 기다리는 중'으로 남아요.">
                          <input
                            type="checkbox"
                            checked={flow.requested.includes(c.id)}
                            onChange={(e) =>
                              change((f) => ({
                                ...f,
                                requested: e.target.checked ? Array.from(new Set([...f.requested, c.id])) : f.requested.filter((x) => x !== c.id),
                              }))
                            }
                          />
                          요청 보냄
                        </label>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {real.length > 0 && (
        <div className="fl-row fl-row--start">
          {flow.alt ? (
            <>
              <select value={flow.alt.id} onChange={(e) => change((f) => ({ ...f, alt: { id: e.target.value, price: f.alt?.price ?? '', qty: f.alt?.qty ?? '' } }))}>
                {real.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <span className="ts-box fl-inline">
                <input
                  inputMode="numeric"
                  placeholder="바꿔 볼 단가"
                  value={flow.alt.price}
                  onChange={(e) => change((f) => ({ ...f, alt: f.alt ? { ...f.alt, price: e.target.value } : null }))}
                />
                <em>원/{u}</em>
              </span>
              <span className="ts-box fl-inline">
                <input
                  inputMode="numeric"
                  placeholder={`물량 (지금 ${draft.quantity.value || '-'})`}
                  value={flow.alt.qty ?? ''}
                  onChange={(e) => change((f) => ({ ...f, alt: f.alt ? { ...f.alt, qty: e.target.value } : null }))}
                />
                <em>{u}</em>
              </span>
              <button type="button" className="btn" onClick={() => change((f) => ({ ...f, alt: null }))}>
                조건 칸 지우기
              </button>
            </>
          ) : (
            <button type="button" className="fl-dash" onClick={() => change((f) => ({ ...f, alt: { id: real[0]?.id ?? '', price: '', qty: '' } }))}>
              + 조건 바꿔 보기: 단가 · 물량
            </button>
          )}
        </div>
      )}

      {/* 12/31 혜인: 안내 문장은 표 아래 작은 글씨 한 묶음으로 */}
      <div className="sim-foot rv-foot">
        <p>계산만 나란히 놓고, 어느 공급사가 좋은지 추천하지 않아요. 손익분기 물량은 판매 예측이 아니라 입력값으로 한 계산이에요.</p>
        <p>등록 단가는 실제 거래가가 아니에요. 견적이 오면 ④에서 바뀌어요.</p>
        {hasPromo && <p>초록 두 줄이 행사예요. 행사가는 ①에서 정하고, 여기서는 공급사별로 행사가에서도 마진이 남는지 봐요.</p>}
        {real.some((c) => c.hasEmail) && <p>메일 주소는 {EMAIL_NOTE}</p>}
      </div>
      </section>

      {real.length > 0 && (
        <>
          {flow.picks.filter((p) => priceOf(p, flow) === null).length > 0 && (
            <p className="ts-muted">
              {flow.picks
                .filter((p) => priceOf(p, flow) === null)
                .map((p) => p.name)
                .join(' · ')}
              (단가 모름)은 ②에서 기본 견적 요청서를 보내요.
            </p>
          )}
        </>
      )}

      <div className="sim-next">
        <a className="btn" href={toHash('review', itemId, 'suppliers')}>
          ← ② 공급사 다시 고르기
        </a>
        <span className="fl-btns">
          <a className="btn" href={toHash('review', itemId, 'record')}>
            요청 없이 ⑤ 기록만 남기기 (보류·포기)
          </a>
          {(() => {
            const n = real.filter((c) => flow.requested.includes(c.id)).length;
            return (
              <a className={`btn${n > 0 ? ' primary' : ''}`} href={toHash('review', itemId, 'request')}>
                {n > 0 ? `${n}곳 요청 보냄 · ④ 견적 받기로 →` : '④ 견적 받기로 →'}
              </a>
            );
          })()}
        </span>
      </div>
    </>
  );
}
