// ② 공급사 찾기 (캔버스 시안 Suppliers). ①의 목표 원가를 기준선으로 온라인도매시장 판매자 목록을 보고, MD가
// [이 등록 단가로 비교]를 눌러 ③으로 가져가요. 처음 순서는 등록 단가 낮은 순(12/31 멘토 피드백 '싼 가격부터', 1/2 팀 구두 협의),
// 단가가 같으면 서버 순서(최근 등록순), 단가 없는 곳은 맨 아래. 최근 등록순으로 바꿀 수 있어요. 업체를 평가하지 않아요.
// 목록은 be #43 모양의 목업 응답이에요. 목표 원가와 차이·지역·MOQ·30일 넘음은 be #43에 없어 목업이 붙여요.
import { type ReactNode, useState } from 'react';
import { NextBar } from './StepBar';
import { toHash } from '../../app/router';
import { addPick, FIRST_ROWS, firstRows, listedDay, MAX_PICKS, pickRows, supplierCounts, useFlow, usePlan, useSims, useSuppliers, type Pick, type SupplierSort } from './flow';
import { goLogin, useLogin } from '../auth/login';
import { num, unitWord, won } from './labels';
import { josa } from '../briefing/format';
import { InfoTitle } from '../../components/common/InfoTitle';
import type { Draft } from './useSimulation';

export interface FlowProps {
  itemId: string;
  itemName: string;
  draft: Draft;
  promo: string;
  target: string;
  /** 제목 안 품목 고르기 (1/1 혜인). */
  picker?: ReactNode;
  /** 단계 표시: 제목 바로 아래에 둬요 (1/1 혜인). */
  steps?: ReactNode;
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
          목표 원가에서 바꾸기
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

export function SuppliersStep({ itemId, itemName, steps, draft, promo, target }: FlowProps) {
  const { plan, loading: planLoading } = usePlan(itemId, draft, promo, target);
  const max = plan?.regular?.max_purchase_price ?? null;
  const list = useSuppliers(itemId, max);
  const [flow, change] = useFlow(itemId);
  const [onlyWithin, setOnlyWithin] = useState(false);
  const [sort, setSort] = useState<SupplierSort>('price');
  const [type, setType] = useState(''); // '' = 전체
  // 서버가 잠갔다고 하면(로그인 만료 등) 화면도 잠근 모양으로 그려요.
  const loggedIn = useLogin() && !list?.data.locked;
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', type: '', price: '' });
  const u = unitWord(list?.data.base_unit ?? 'kg');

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

  // 1/2 혜인: 등록 단가 낮은 순(구두 협의, flow.ts byPrice)으로 시작해요. 1/2 민지(멘토 피드백 7): 최근 등록순·업체 구분을 고를 수 있어요.
  const all = list?.data.suppliers ?? [];
  const rows = pickRows(all, { sort, type, onlyWithin: onlyWithin && max !== null });
  // 처음에는 10곳만. 품목·정렬·조건을 바꾸면 key가 달라져서 다시 10곳부터예요.
  const viewKey = [itemId, sort, type, onlyWithin && max !== null].join('|');
  const [more, setMore] = useState({ key: viewKey, all: false });
  if (more.key !== viewKey) setMore({ key: viewKey, all: false });
  const shown = firstRows(rows, more.all ? rows.length : FIRST_ROWS, (r) => picked(r.supplier_id, r.supplier_name));
  const { count, byType } = supplierCounts(list?.data);
  const filtered = type !== '' || (onlyWithin && max !== null);
  // 실제 목록(be #43)에는 MOQ·30일 넘음이 없어요: 값이 있을 때만 칸과 안내를 둬요(fe #96 민지 3번, 예시 모드에는 있어요).
  const hasMoq = all.some((r) => r.moq);
  const hasStale = all.some((r) => r.stale);
  const known = flow.picks.filter((p) => p.price !== null);
  const unknown = flow.picks.filter((p) => p.price === null);

  return (
    <>
      <div className="ts-head">
        {/* 1/2 혜인: 품목 이름은 화면 제목 '[품목 ⌄] 도입 검토'로 옮기고 단계 제목 줄은 뺐어요. 단계 이름은 단계 표시에 있어요. */}
        {steps}
        <p>목표 원가와 견줘 공급사 목록을 봐요. 비교할 곳은 직접 골라요. 가격을 아는 곳은 견적을 기다리지 않고 바로 매입 조건 비교로 넘어가요.</p>
      </div>
      <Baseline itemId={itemId} draft={draft} promo={promo} target={target} />

      <section className="fl-box">
        <div className="fl-row">
          {/* 1/2 혜인: 표 아래 안내 문장(서버 notes·판매 희망가 안내)은 화면에서 빼고 ⓘ 안으로. 안내 뜻은 fe #94 그대로 */}
          <InfoTitle
            as="h2"
            title={`온라인도매시장에 ${itemName}${josa(itemName, '을', '를')} 올린 공급사`}
            label="목록 읽는 법 보기"
            info={
              <>
                등록 단가는 공급사가 올린 <b>판매 희망가</b>예요. 실제 거래가나 견적이 아니라서, 목표 원가보다 높아도 협상 여지가 있고 낮아도 그
                값에 산다는 뜻은 아니에요. 낮은 단가순도 최근 등록순도 <b>추천 순위가 아니에요</b>. 공급사 이름 아래는 그 단가로
                올린 상품 이름이에요: 품종과 포장이 서로 달라서 같이 봐 주세요. ✓는 [이 등록 단가로 비교]를 누른 곳이에요(자동으로
                넣지 않아요).{hasStale ? ' 30일 넘은 등록은 흐리게 보여요.' : ''}
                {hasMoq ? '' : ' 최소 주문 수량(MOQ)은 이 자료에 없어서 견적을 요청할 때 물어봐요.'}
                {list?.notes.map((n) => (
                  <span key={n}>
                    <br />
                    {n}
                  </span>
                ))}
              </>
            }
          />
          <div className="fl-tools">
            <label className={onlyWithin && max !== null ? 'on' : undefined} title={max === null ? '목표 원가를 정하면 쓸 수 있어요' : undefined}>
              <input type="checkbox" checked={onlyWithin && max !== null} disabled={max === null} onChange={(e) => setOnlyWithin(e.target.checked)} /> 목표 원가 이하만
            </label>
            <select aria-label="업체 구분" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">전체 구분 ({count})</option>
              {byType.map(([t, n]) => (
                <option key={t} value={t}>
                  {t} ({n})
                </option>
              ))}
            </select>
            <select aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value as SupplierSort)}>
              <option value="price">낮은 단가순</option>
              <option value="recent">최근 등록순</option>
            </select>
          </div>
        </div>
        {loggedIn && list && (
          <p className="fl-count">
            공급사 <b>{count}곳</b> · 단가 있는 {list.data.priced_count}곳
            {list.data.within_count !== null && (
              <>
                {' '}
                중 목표 원가 이하 <b>{list.data.within_count}곳</b>
              </>
            )}
            {max === null && !planLoading && (
              <>
                {' '}
                · <a href={toHash('review', itemId, 'target')}>목표 원가를 정하면</a> 이하인 곳만 볼 수 있어요
              </>
            )}
            {/* 낮은 단가순이면 위쪽 줄은 원래 이하라서, 걸러도 첫 화면이 그대로예요: 몇 곳이 빠졌는지 말해 줘요. */}
            {filtered && (
              <span className="fl-count__now" role="status">
                조건에 맞는 {rows.length}곳 · {count - rows.length}곳 빠짐
              </span>
            )}
          </p>
        )}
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
          <table className={`fl-table${hasMoq ? '' : ' fl-sup'}`}>
            <thead>
              <tr>
                <th>비교</th>
                <th>공급사</th>
                <th>구분 · 지역</th>
                <th>등록 단가 (1{u} 환산)</th>
                <th>목표 원가</th>
                <th>판매 단위</th>
                {hasMoq && <th>MOQ</th>}
                <th>단가 등록일</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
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
                      {r.product && <small className="fl-sub">{r.product}</small>}
                    </td>
                    <td>
                      {r.supplier_type}
                      {r.region ? ` · ${r.region}` : ''}
                    </td>
                    <td>{r.unit_price !== null ? won(r.unit_price) : <span className="ts-muted">단가 모름</span>}</td>
                    {/* 서버는 이하인지만 알려 줘요(be #43 within). 차이 금액은 예시 모드에만 있어요. */}
                    <td className={r.within === null ? '' : r.within ? 'under' : 'over'}>
                      {r.within === null ? '—' : r.within ? '이하' : '초과'}
                      {r.price_gap != null && ` ${signed(r.price_gap)}`}
                    </td>
                    <td>{r.pack_kg ? `${num(r.pack_kg)}kg 상자` : '—'}</td>
                    {hasMoq && <td>{r.moq ? `${num(r.moq)}${u}` : '—'}</td>}
                    <td>
                      {listedDay(r.price_listed_on ?? r.last_listed_on)}
                      {r.price_listed_on && r.price_listed_on !== r.last_listed_on && <small className="fl-sub">최근 등록 {listedDay(r.last_listed_on)}</small>}
                      {r.stale && <span className="fl-pill">30일 넘음</span>}
                    </td>
                  </tr>
                );
              })}
              {list && loggedIn && rows.length === 0 && (
                <tr>
                  <td colSpan={hasMoq ? 8 : 7} className="ts-muted">
                    조건에 맞는 공급사가 없어요.
                  </td>
                </tr>
              )}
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
                    <td className={gap === null ? '' : gap > 0 ? 'over' : 'under'}>{gap === null ? '—' : `${gap > 0 ? '초과' : '이하'} ${signed(gap)}`}</td>
                    <td>—</td>
                    {hasMoq && <td>—</td>}
                    <td>직접 입력</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {loggedIn && shown.length < rows.length && (
          <button type="button" className="btn fl-more" onClick={() => setMore({ key: viewKey, all: true })}>
            더보기 ({shown.length} / {rows.length}곳)
          </button>
        )}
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
              + 공급사 직접 추가
            </button>
          </div>
        )}
      </section>

      <NextBar
        itemId={itemId}
        back={{ step: 'target', label: '목표 원가' }}
        status={known.length || unknown.length ? `바로 비교 ${known.length}곳 · 견적 요청 ${unknown.length}곳` : '비교할 공급사를 골라 주세요.'}
        next={{ step: 'compare', label: '매입 조건 비교' }}
      />
    </>
  );
}
