// ④ 요청·견적 받기 (캔버스 시안 Step2b). 요청한 곳과 받은 견적을 카드로 모아요. 견적이 오면 ③ 비교의 그 칸 단가가
// 견적으로 바뀌어요. 목표 원가와 차이는 공급사마다 POST /v1/simulations로 받아요(서버 값).
// 12/31 혜인: 회신 글을 붙여 넣으면 브라우저 안에서 규칙으로 읽어 칸을 미리 채워요(parseQuote, LLM·서버 전송 없음). MD가 확인하고 저장해요.
import { useEffect, useState } from 'react';
import { toHash } from '../../app/router';
import { SHIP_EXTRA_NOTE, shipExtra, useFlow, useSims, type Quote } from './flow';
import { unitWord, won } from './labels';
import { Baseline, type FlowProps } from './SuppliersStep';
import { PARSE_LABEL, parseQuote, type ParsedKey } from './parseQuote';

/** 받은 견적함 [④에 넣기]가 넘기는 회신 글(이 탭에서 한 번만 읽고 지워요). */
export const PASTE_KEY = 'fa.review.paste';
export interface PasteHandoff {
  itemId: string;
  id: string;
  text: string;
  on: string;
  via: string;
}

const FIELDS: Array<[keyof Quote, string]> = [
  ['terms', '가격 조건'],
  ['moq', 'MOQ'],
  ['grade', '등급·크기'],
  ['ship', '수확·출고'],
  ['shelf', '유통기한'],
  ['pack', '포장·입고'],
  ['promoShare', '판촉비 분담'],
];
const BLANK = { id: '', price: '', terms: '', moq: '', grade: '', ship: '', shelf: '', pack: '', promoShare: '', via: '메일', on: '' };

export function RequestStep({ itemId, itemName, draft, promo, target }: FlowProps) {
  const [flow, change] = useFlow(itemId);
  const [form, setForm] = useState<typeof BLANK | null>(null);
  const [paste, setPaste] = useState('');
  const [auto, setAuto] = useState<ParsedKey[] | null>(null);
  const fill = (text: string, base: typeof BLANK) => {
    const got = parseQuote(text, itemId === 'F02' ? 'count' : 'kg');
    const keys = Object.keys(got) as ParsedKey[];
    setAuto(keys);
    return { ...base, ...got };
  };
  const openForm = (base: typeof BLANK) => {
    setPaste('');
    setAuto(null);
    setForm(base);
  };
  const edit = (k: keyof typeof BLANK, v: string) => {
    if (!form) return;
    setForm({ ...form, [k]: v });
    if (auto?.includes(k as ParsedKey)) setAuto(auto.filter((x) => x !== k));
  };
  // 받은 견적함에서 넘어온 회신 글: 칸을 열고 글을 넣어 바로 읽어요.
  useEffect(() => {
    let h: PasteHandoff | null = null;
    try {
      h = JSON.parse(sessionStorage.getItem(PASTE_KEY) ?? 'null') as PasteHandoff | null;
    } catch {
      h = null;
    }
    if (!h || h.itemId !== itemId) return;
    sessionStorage.removeItem(PASTE_KEY);
    setPaste(h.text);
    setForm(fill(h.text, { ...BLANK, id: h.id, on: h.on, via: h.via }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);
  const u = unitWord(itemId === 'F02' ? 'count' : 'kg');
  const requested = flow.picks.filter((p) => flow.requested.includes(p.id));
  const got = requested.filter((p) => flow.quotes[p.id]);
  const waiting = requested.filter((p) => !flow.quotes[p.id]);
  const { sims } = useSims(
    itemId,
    draft,
    target,
    got.map((p) => ({ key: p.id, price: flow.quotes[p.id]?.price ?? 0 })),
  );

  // 12/31 혜인: '+ 견적 추가' 카드·'견적마다 같이 남는 것' 카드 대신 버튼 하나. 요청 없이 받은 견적도 넣을 수 있어요.
  const openNew = () => openForm({ ...BLANK, id: waiting[0]?.id ?? '' });
  const addBtn = (primary: boolean) =>
    form ? null : (
      <button type="button" className={`btn fl-sm${primary ? ' primary' : ''} fl-addq`} onClick={openNew}>
        + 받은 견적 넣기
      </button>
    );

  return (
    <>
      <div className="ts-head">
        <h1>{itemName} 요청·견적 받기</h1>
      </div>
      <Baseline itemId={itemId} draft={draft} promo={promo} target={target} />

      {/* 12/31 혜인: 요청 현황을 KPI 칸으로 (인텔식 소제목) */}
      <section className="rv-sec" aria-label="요청 현황">
        <h2 className="rv-sec__title">요청 현황</h2>
        <div className="sim-kpis rv-kpis">
          <div>
            <span>요청한 곳</span>
            <b>{requested.length}곳</b>
          </div>
          <div>
            <span>회신 옴</span>
            <b>{got.length}곳</b>
            {got.length > 0 && <small className="rv-kpis__who">{got.map((p) => p.name).join(' · ')}</small>}
          </div>
          <div>
            <span>기다리는 중</span>
            <b>{waiting.length}곳</b>
            {waiting.length > 0 && <small className="rv-kpis__who">{waiting.map((p) => p.name).join(' · ')}</small>}
          </div>
        </div>
        {requested.length === 0 ? (
          <div className="fl-empty">
            <p>아직 요청한 곳이 없어요. ③ 비교표에서 메일로 요청하고 [요청 보냄]을 체크하면 여기 모여요.</p>
            <a className="btn primary" href={toHash('review', itemId, 'compare')}>
              ③ 비교표로 가기
            </a>
            <span className="fl-empty__or">요청 없이 받은 견적이 있으면 {addBtn(false)}</span>
          </div>
        ) : (
          got.length === 0 && <div className="fl-addrow">{addBtn(true)}</div>
        )}
      </section>

      {got.length > 0 && (
        <section className="rv-sec" aria-label="받은 견적">
          <h2 className="rv-sec__title">
            받은 견적
            <span className="rv-sec__link">{addBtn(false)}</span>
          </h2>
        <div className="fl-quotes">
          {got.map((p) => {
            const q = flow.quotes[p.id];
            if (!q) return null;
            const gap = sims[p.id]?.target_margin?.purchase_price_gap ?? null;
            return (
              <article key={p.id} className="fl-quote">
                {/* 12/31 혜인: 인텔처럼 카드 없이 — 이름·받은 날 줄, 큰 단가 + 목표 원가 차이, 조건은 KPI 칸 한 줄 */}
                <div className="fl-quote__top">
                  <strong>{p.name}</strong>
                  <span className="ts-muted">
                    {p.type} · {q.on} {q.via}
                  </span>
                  <button
                    type="button"
                    className="btn fl-sm fl-quote__edit"
                    onClick={() => openForm({ ...BLANK, ...Object.fromEntries(Object.entries(q).map(([k, v]) => [k, String(v)])), id: p.id })}
                  >
                    고치기
                  </button>
                </div>
                <div className="fl-quote__main">
                  <b className="fl-quote__price">
                    {won(q.price)}
                    <small>/{u}</small>
                  </b>
                  {gap !== null && (
                    // 배송비 별도면 단가만 비교한 값이라 색을 빼고 그 사실을 붙여요 (선진 1번).
                    <span className={shipExtra(q.terms) ? 'fl-flag' : `fl-flag ${gap > 0 ? 'over' : 'under'}`}>
                      {gap > 0 ? `목표 원가보다 ${won(gap)} 높아요` : gap < 0 ? `목표 원가보다 ${won(-gap)} 낮아요` : '목표 원가와 같아요'}
                      {shipExtra(q.terms) && ` · ${SHIP_EXTRA_NOTE}`}
                    </span>
                  )}
                </div>
                <dl>
                  {FIELDS.map(([k, label]) => (
                    <div key={k} className={k === 'promoShare' ? 'promo' : undefined}>
                      <dt>{label}</dt>
                      <dd>{q[k] || '—'}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            );
          })}
        </div>
        </section>
      )}

      {form ? (
        <form
          className="fl-box fl-qform"
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.id || !/^\d+$/.test(form.price.trim())) return;
            const { id, price, ...rest } = form;
            change((f) => ({
              ...f,
              requested: f.requested.includes(id) ? f.requested : [...f.requested, id],
              quotes: { ...f.quotes, [id]: { ...rest, price: Number(price) } },
            }));
            setForm(null);
          }}
        >
          <h2>견적 넣기</h2>
          <div className="fl-paste">
            <label>
              회신 글 붙여 넣기 (선택)
              <textarea
                rows={5}
                value={paste}
                placeholder={'메일·카톡으로 받은 회신 글을 붙여 넣어요.\n예) - 단가: 12,000원/kg\n    - 최소 주문: 150kg'}
                onChange={(e) => setPaste(e.target.value)}
              />
            </label>
            <div className="fl-paste__act">
              <button type="button" className="btn fl-sm" disabled={!paste.trim()} onClick={() => setForm(fill(paste, form))}>
                글에서 칸 채우기
              </button>
              <span className="ts-muted">이 브라우저 안에서만 읽어요. 글은 저장하지 않아요.</span>
            </div>
            {auto && (
              <p className={`fl-paste__say${auto.length === 0 ? ' none' : ''}`} role="status">
                {auto.length === 0
                  ? '글에서 읽은 칸이 없어요. 칸에 직접 넣어요.'
                  : `글에서 ${auto.length}칸을 읽었어요(초록 칸). 맞는지 확인하고 저장해요.`}
                {auto.length > 0 &&
                  (() => {
                    const miss = (Object.keys(PARSE_LABEL) as ParsedKey[]).filter((k) => !auto.includes(k) && !form[k]);
                    return miss.length ? ` 못 찾은 칸: ${miss.map((k) => PARSE_LABEL[k]).join(', ')}` : '';
                  })()}
              </p>
            )}
          </div>
          <label>
            공급사
            <select value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })}>
              <option value="">고르기</option>
              {flow.picks.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            견적 단가 (원/{u})
            <input inputMode="numeric" className={auto?.includes('price') ? 'fl-auto' : undefined} value={form.price} onChange={(e) => edit('price', e.target.value)} />
          </label>
          {FIELDS.map(([k, label]) => (
            <label key={k}>
              {label}
              <input className={auto?.includes(k as ParsedKey) ? 'fl-auto' : undefined} value={form[k]} onChange={(e) => edit(k, e.target.value)} />
            </label>
          ))}
          <label>
            받은 경로
            <select value={form.via} onChange={(e) => setForm({ ...form, via: e.target.value })}>
              {['메일', '카톡', 'PDF', '전화'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            받은 날
            <input type="date" value={form.on} onChange={(e) => setForm({ ...form, on: e.target.value })} />
          </label>
          <div className="fl-btns">
            <button type="submit" className="btn primary">
              저장
            </button>
            <button type="button" className="btn" onClick={() => setForm(null)}>
              취소
            </button>
          </div>
        </form>
      ) : null}
      <div className="sim-foot rv-foot">
        <p>견적이 하나 올 때마다 ③ 표가 다시 계산돼요(단가 자리가 견적으로 바뀌어요). 판촉비 분담 답도 ③의 '판촉비 분담' 줄에 들어가요.</p>
        <p>견적을 넣으면 받은 날·경로와 ①의 기준이 함께 남아요.</p>
        <p>기다리는 곳이 있어도 ⑤로 갈 수 있어요.</p>
      </div>

      <div className="sim-next">
        {got.length > 0 && (
          <a className="btn" href={toHash('review', itemId, 'compare')}>
            견적 반영해서 ③ 다시 비교
          </a>
        )}
        <a className="btn primary" href={toHash('review', itemId, 'record')}>
          ⑤ 결정·기록으로 →
        </a>
      </div>
    </>
  );
}
