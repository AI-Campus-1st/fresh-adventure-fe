// ② 공급사 찾기 (캔버스 시안 Suppliers). ①의 목표 원가를 기준선으로 온라인도매시장 판매자 목록을 보고, MD가
// [이 등록 단가로 비교]를 눌러 ③으로 가져가요. 순서는 최근 등록순만(가격순 없음), 업체를 평가하지 않아요.
// 목록은 be #43 모양의 목업 응답이에요. 목표 원가와 차이·지역·MOQ·30일 넘음은 be #43에 없어 목업이 붙여요.
import { useState } from 'react';
import { toHash } from '../../app/router';
import { addPick, ASK_TERMS, listedDay, MAX_PICKS, useFlow, usePlan, useSims, useSuppliers, type Pick } from './flow';
import { goLogin, useLogin } from '../auth/login';
import { num, unitWord, won } from './labels';
import { josa } from '../briefing/format';
import type { Draft } from './useSimulation';

export interface FlowProps {
  itemId: string;
  itemName: string;
  draft: Draft;
  promo: string;
  target: string;
}

const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${num(Math.abs(v))}원`;

export function Baseline({ itemId, draft, promo, target }: Omit<FlowProps, 'itemName'>) {
  const { plan, loading, err } = usePlan(itemId, draft, promo, target);
  const u = unitWord(plan?.base_unit ?? 'kg');
  const reg = plan?.regular?.max_purchase_price ?? null;
  const none = loading ? '계산 중…' : err ? '계산하지 못했어요' : '-';
  const pr = plan?.promo?.max_purchase_price ?? null;
  // 12/31 혜인: ③처럼 KPI 칸 + 인텔식 소제목
  return (
    <section className="rv-sec" aria-label="내가 정한 기준">
      <h2 className="rv-sec__title">
        내가 정한 기준
        <a className="rv-sec__link" href={toHash('review', itemId, 'target')}>
          ①에서 바꾸기
        </a>
      </h2>
      <div className="sim-kpis rv-kpis">
        <div>
          <span>목표 원가 (정가 기준)</span>
          <b>{reg !== null ? `${won(reg)}/${u}` : none}</b>
        </div>
        {plan?.promo && (
          <div>
            <span>행사가 {won(plan.promo.selling_price)}일 때 목표 원가</span>
            <b>{pr !== null ? `${won(pr)}/${u}` : none}</b>
          </div>
        )}
        <div>
          <span>초도 물량</span>
          <b>{draft.quantity.value ? `${num(Number(draft.quantity.value))}${u}` : '-'}</b>
        </div>
      </div>
    </section>
  );
}

export function SuppliersStep({ itemId, itemName, draft, promo, target }: FlowProps) {
  const { plan } = usePlan(itemId, draft, promo, target);
  const max = plan?.regular?.max_purchase_price ?? null;
  const list = useSuppliers(itemId, max);
  const [flow, change] = useFlow(itemId);
  const [onlyWithin, setOnlyWithin] = useState(false);
  // 서버가 잠갔다고 하면(로그인 만료 등) 화면도 잠근 모양으로 그려요.
  const loggedIn = useLogin() && !list?.data.locked;
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', type: '', price: '' });
  const [copied, setCopied] = useState<string | null>(null);
  const u = unitWord(list?.data.base_unit ?? 'kg');
  const qty = draft.quantity.value ? `${num(Number(draft.quantity.value))}${u}` : '초도 물량';

  const own = flow.picks.filter((p) => p.source === 'own');
  const { sims: ownSims } = useSims(
    itemId,
    draft,
    target,
    own.filter((p) => p.price !== null).map((p) => ({ key: p.id, price: p.price as number })),
  );
  // 번호만 같고 이름이 다르면 다른 공급사예요: 적재 뒤 supplier_id가 다시 매겨질 수 있어서 이름도 같이 봐요(API_SPEC 0.10 §3.6, main #208).
  const same = (p: Pick, id: string, name: string) => p.id === id && p.name === name;
  const picked = (id: string, name: string) => flow.picks.some((p) => same(p, id, name));
  const toggle = (p: Pick) =>
    change((f) => ({ ...f, picks: picked(p.id, p.name) ? f.picks.filter((x) => !same(x, p.id, p.name)) : addPick(f.picks, p) }));
  const full = flow.picks.length >= MAX_PICKS;

  const rows = (list?.data.suppliers ?? []).filter((r) => !onlyWithin || r.within);
  // 실제 목록(be #43)에는 MOQ·30일 넘음이 없어요: 값이 있을 때만 칸과 안내를 둬요(fe #96 민지 3번, 예시 모드에는 있어요).
  const hasMoq = rows.some((r) => r.moq);
  const hasStale = rows.some((r) => r.stale);
  const known = flow.picks.filter((p) => p.price !== null);
  const unknown = flow.picks.filter((p) => p.price === null);
  const ask = (name: string) =>
    `${name} · ${itemName} 견적을 부탁드립니다. 초도 물량 ${qty}입니다. 1${u} 단가와 부가세·배송비 포함 여부, ${ASK_TERMS}도 함께 알려 주세요.`; // 12/31: 목표 원가는 요청서에 넣지 않아요(기획안 4-9)

  return (
    <>
      <div className="ts-head">
        <h1>{itemName} 공급사 찾기</h1>
        <p>①의 목표 원가와 견줘 공급사 목록을 봐요. 비교할 곳은 직접 골라요. 가격을 아는 곳은 견적을 기다리지 않고 바로 ③에서 비교해요.</p>
      </div>
      <Baseline itemId={itemId} draft={draft} promo={promo} target={target} />

      <section className="fl-box">
        <div className="fl-row">
          <h2>온라인도매시장에 {itemName}{josa(itemName, '을', '를')} 올린 공급사</h2>
          <div className="fl-tools">
            <label>
              <input type="checkbox" checked={onlyWithin} onChange={(e) => setOnlyWithin(e.target.checked)} /> 목표 원가 이하만
            </label>
            <span>최근 등록순</span>
          </div>
        </div>
        {!loggedIn && (
          <div className="ask-answer">
            <p>
              공급사 <b>{list?.data.supplier_count ?? 0}곳</b> · 공급사 이름과 등록 단가는 로그인하면 보여요.
            </p>
            <button type="button" className="btn primary ask-answer__more" onClick={() => goLogin('supplier')}>
              로그인하고 공급사 보기
            </button>
          </div>
        )}
        <div className={`fl-scroll${loggedIn ? '' : ' ask-lock__blur'}`} aria-hidden={!loggedIn}>
          <table className="fl-table">
            <thead>
              <tr>
                <th>비교</th>
                <th>공급사</th>
                <th>구분 · 지역</th>
                <th>등록 단가 (1{u} 환산)</th>
                <th>목표 원가와 차이</th>
                <th>판매 단위</th>
                {hasMoq && <th>MOQ</th>}
                <th>등록일</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const on = picked(r.supplier_id, r.supplier_name);
                return (
                  <tr key={r.supplier_id} className={r.stale ? 'dim' : undefined}>
                    <td>
                      {r.unit_price !== null ? (
                        <button
                          type="button"
                          className={`fl-chk${on ? ' on' : ''}`}
                          aria-pressed={on}
                          disabled={!on && full}
                          title={!on && full ? `최대 ${MAX_PICKS}곳까지 비교해요` : '이 등록 단가로 비교'}
                          onClick={() =>
                            toggle({ id: r.supplier_id, name: r.supplier_name, type: r.supplier_type, price: r.unit_price, source: 'listed', hasEmail: r.has_email })
                          }
                        >
                          {on ? '✓' : ''}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`fl-chk${on ? ' on' : ''}`}
                          aria-pressed={on}
                          disabled={!on && full}
                          title={!on && full ? `최대 ${MAX_PICKS}곳까지 비교해요` : '견적 요청서 먼저'}
                          onClick={() =>
                            toggle({ id: r.supplier_id, name: r.supplier_name, type: r.supplier_type, price: null, source: 'listed', hasEmail: r.has_email })
                          }
                        >
                          {on ? '✓' : ''}
                        </button>
                      )}
                    </td>
                    <td>
                      <b>{r.supplier_name}</b>
                      {!r.has_email && <span className="fl-pill">메일 정보 없음</span>}
                    </td>
                    <td>
                      {r.supplier_type}
                      {r.region ? ` · ${r.region}` : ''}
                    </td>
                    <td>{r.unit_price !== null ? won(r.unit_price) : <span className="ts-muted">단가 모름</span>}</td>
                    <td className={r.price_gap == null ? '' : r.price_gap > 0 ? 'over' : 'under'}>{r.price_gap == null ? '—' : signed(r.price_gap)}</td>
                    <td>{r.pack_kg ? `${num(r.pack_kg)}kg 상자` : '—'}</td>
                    {hasMoq && <td>{r.moq ? `${num(r.moq)}${u}` : '—'}</td>}
                    <td>
                      {listedDay(r.last_listed_on)}
                      {r.stale && <span className="fl-pill">30일 넘음</span>}
                    </td>
                  </tr>
                );
              })}
              {own.map((p) => {
                const s = ownSims[p.id];
                const gap = s?.target_margin?.purchase_price_gap ?? null;
                return (
                  <tr key={p.id} className="own">
                    <td>
                      <button type="button" className="fl-chk on" aria-pressed title="비교에서 빼기" onClick={() => toggle(p)}>
                        ✓
                      </button>
                    </td>
                    <td>
                      <b>{p.name}</b> <span className="fl-pill">직접 추가</span>
                    </td>
                    <td>{p.type || '—'}</td>
                    <td>
                      {p.price !== null ? (
                        <>
                          {won(p.price)} <span className="fl-pill">지난 단가 직접 입력</span>
                        </>
                      ) : (
                        <span className="ts-muted">단가 모름</span>
                      )}
                    </td>
                    <td className={gap === null ? '' : gap > 0 ? 'over' : 'under'}>{gap === null ? '—' : signed(gap)}</td>
                    <td>—</td>
                    <td>—</td>
                    <td>직접 입력</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {list?.notes.map((n) => (
          <p key={n} className="ts-muted">
            {n}
          </p>
        ))}
        <p className="ts-muted">
          등록 단가는 공급사가 올린 <b>판매 희망가</b>예요. 실제 거래가나 견적이 아니라서, 목표 원가보다 높아도 협상 여지가 있고 낮아도 그 값에 산다는 뜻은
          아니에요. 순서는 최근 등록순이고 <b>추천 순위가 아니에요</b>. ✓는 [이 등록 단가로 비교]를 누른 곳이에요 (자동으로 넣지 않아요).{hasStale ? ' 30일 넘은 등록은 흐리게 보여요.' : ''}
        </p>
        {adding ? (
          <form
            className="fl-add"
            onSubmit={(e) => {
              e.preventDefault();
              if (!form.name.trim()) return;
              const price = /^\d+$/.test(form.price.trim()) ? Number(form.price) : null;
              change((f) => ({
                ...f,
                picks: addPick(f.picks, { id: `own-${Date.now()}`, name: form.name.trim(), type: form.type.trim(), price, source: 'own', hasEmail: false }),
              }));
              setForm({ name: '', type: '', price: '' });
              setAdding(false);
            }}
          >
            <input placeholder="공급사 이름" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input placeholder="구분 · 지역 (선택)" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} />
            <input placeholder={`지난 단가 원/${u} (모르면 비워 두기)`} inputMode="numeric" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            <button type="submit" className="btn primary">
              추가
            </button>
            <button type="button" className="btn" onClick={() => setAdding(false)}>
              취소
            </button>
          </form>
        ) : (
          <div className="fl-row fl-row--start">
            <button type="button" className="fl-dash" disabled={full} title={full ? `최대 ${MAX_PICKS}곳까지 비교해요` : undefined} onClick={() => setAdding(true)}>
              + 거래하던 공급사 직접 추가
            </button>
            <span className="ts-muted">기존 거래처를 넣을 때 지난 단가를 알면 적어 두고 비교에 넣어요. 모르면 비워 두고 견적 요청서부터 보내요.</span>
          </div>
        )}
      </section>

      <div className="fl-two">
        <section className="fl-box fl-box--green">
          <div className="fl-row">
            <h2>가격을 아는 {known.length}곳 · 바로 비교</h2>
            <span className="fl-tag">기다리지 않아요</span>
          </div>
          <p className="ts-muted">
            {known.length
              ? `${known.map((p) => `${p.name}(${p.source === 'listed' ? '등록 단가' : '직접 입력'})`).join(' · ')}. ③에서 목표 원가와 견줘 보고, 차이에 맞춘 공급사별 견적 요청서를 써요.`
              : '목록에서 [이 등록 단가로 비교]를 누르거나 지난 단가를 넣은 거래처를 추가하면 여기에 모여요.'}
          </p>
          <a className="btn primary fl-self" href={toHash('review', itemId, 'compare')}>
            ③ 먼저 비교해 보기 →
          </a>
        </section>
        <section className="fl-box">
          <div className="fl-row">
            <h2>단가 모르는 {unknown.length}곳 · 견적 요청서 먼저</h2>
          </div>
          {unknown.length === 0 && <p className="ts-muted">단가를 모르는 곳을 고르면 기본 견적 요청서가 여기 나와요.</p>}
          {unknown.map((p) => (
            <div key={p.id} className="fl-letter">
              <p>{ask(p.name)}</p>
              <div className="fl-btns">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    void navigator.clipboard?.writeText(ask(p.name));
                    setCopied(p.id);
                  }}
                >
                  {copied === p.id ? '복사했어요' : '문구 복사'}
                </button>
                <a
                  className="btn primary"
                  href={toHash('review', itemId, 'request')}
                  onClick={() => change((f) => ({ ...f, requested: f.requested.includes(p.id) ? f.requested : [...f.requested, p.id] }))}
                >
                  요청 보냄으로 표시 → ④
                </a>
              </div>
            </div>
          ))}
        </section>
      </div>

      <div className="sim-next">
        <a className="btn" href={toHash('review', itemId, 'target')}>
          ← ① 목표 원가
        </a>
      </div>
    </>
  );
}
