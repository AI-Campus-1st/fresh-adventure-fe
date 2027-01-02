// ① '행사 계획할 때 참고': 11번가에서 지금 잘 팔리는 같은 품목의 정가·할인가·상품명 특징.
// 제안 API `GET /v1/items/{id}/promo-market` (be 아직 없음, 목업은 개발 서버가 11번가 Open API를 그때그때 불러요).
// 11번가 약관 제6조 ④ 때문에 저장하지 않고 열 때마다 불러요. 집계(할인율·말 세기)는 서버 값만 보여 줘요.
// 행사 계획을 열면 할인 중간값으로 행사가 시작값을 채워요(1/1 혜인, MD가 고쳐요). "이렇게 하세요"라고 말하지 않아요(PTS §11.2).
import { useEffect, useState } from 'react';
import { apiGet } from '../../services/api/client';
import { num, won } from './labels';
import { KpiBoard } from '../intel/Kpi';
import '../intel/intel.css';

interface PromoProduct {
  name: string;
  price: number | null;
  sale_price: number | null;
  discount_pct: number | null;
  review_count: number;
  url: string | null;
}
interface PromoMarketData {
  item_id: string;
  status: 'available' | 'na';
  na_reason: string | null;
  source?: string;
  keyword?: string;
  fetched_at?: string;
  sample_count?: number;
  dropped_count?: number;
  on_sale_count?: number;
  discount_pct?: { min: number; median: number; max: number } | null;
  tags?: Array<{ label: string; count: number }>;
  pack_sizes?: { with_weight: number; bins: Array<{ label: string; count: number }> };
  top?: PromoProduct[];
}

export type PromoMarketState = { state: 'loading' } | { state: 'ok'; d: PromoMarketData } | { state: 'error' };
type S = PromoMarketState;

/** 한 번만 불러서 11번가 현황 표와 행사 계획 시작값(할인 중간값)이 같이 써요(1/1 혜인). */
export function usePromoMarket(itemId: string): S {
  const [s, setS] = useState<S>({ state: 'loading' });
  useEffect(() => {
    const ctrl = new AbortController();
    setS({ state: 'loading' });
    apiGet<{ data: PromoMarketData }>(`/items/${encodeURIComponent(itemId)}/promo-market`, { signal: ctrl.signal })
      .then((b) => setS({ state: 'ok', d: b.data }))
      .catch(() => {
        if (!ctrl.signal.aborted) setS({ state: 'error' });
      });
    return () => ctrl.abort();
  }, [itemId]);
  return s;
}

export function PromoMarket({ itemName, s }: { itemName: string; s: S }) {
  const d = s.state === 'ok' ? s.d : null;
  const time = d?.fetched_at ? new Date(d.fetched_at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : null;

  return (
    <section id="ts-promo-ref" data-no-memo className="ts-card ts-card--promo ts-flat" aria-label={`실시간 11번가 판매 현황 · ${itemName}`}>
      <div className="pm-head">
        <h2>실시간 11번가 판매 현황</h2>
        {time && <span>{time}</span>}
      </div>
      {s.state === 'loading' && <p className="ts-muted">11번가에서 불러오는 중…</p>}
      {s.state === 'error' && <p className="ts-muted">11번가를 불러오지 못했어요.</p>}
      {d && d.status !== 'available' && <p className="ts-muted">{d.na_reason}</p>}
      {d && d.status === 'available' && (
        <>
          <KpiBoard
            cells={[
              { label: '할인 중인 상품', value: `${d.sample_count}개 중 ${d.on_sale_count}개`, foot: '잘 팔리는 순 상위' },
              {
                label: '할인 폭',
                value: d.discount_pct ? `${num(d.discount_pct.min)}~\u200b${num(d.discount_pct.max)}%` : '-',
                foot: d.discount_pct ? `중간값 ${num(d.discount_pct.median)}%` : '할인 중인 상품이 없어요',
              },
            ]}
          />
          {!!d.tags?.length && (
            <div className="pm-tags">
              <span>상품명에 자주 쓴 말</span>
              <ul>
                {d.tags.map((t) => (
                  <li key={t.label}>
                    {t.label} <b>{t.count}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!d.pack_sizes?.bins.length && (
            <div className="pm-tags">
              <span>포장 단위 (무게가 적힌 {d.pack_sizes.with_weight}개)</span>
              <ul>
                {d.pack_sizes.bins.map((b) => (
                  <li key={b.label}>
                    {b.label} <b>{b.count}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* 공개 글용 사진: ?shot=1이면 11번가 상품 목록을 가려요(약관 제6조 ④, 목업 전용). */}
          {!!d.top?.length && new URLSearchParams(window.location.search).has('shot') && (
            <div className="pm-hidden">상위 {d.top.length}개 상품명·가격 (공개 글에서는 가림 · 화면에서는 11번가 링크와 함께 보여요)</div>
          )}
          {!!d.top?.length && !new URLSearchParams(window.location.search).has('shot') && (
            <div className="table-wrap pm-table">
              <table className="data-table">
                <caption className="sr-only">11번가 잘 팔리는 순 상위 {d.top.length}개</caption>
                <thead>
                  <tr>
                    <th scope="col" className="num">순위</th>
                    <th scope="col">상품명</th>
                    <th scope="col" className="num">정가</th>
                    <th scope="col" className="num">할인가</th>
                    <th scope="col" className="num">할인율</th>
                  </tr>
                </thead>
                <tbody>
                  {d.top.map((p, i) => {
                    const sale = p.discount_pct !== null && p.price !== null;
                    return (
                      <tr key={`${i}-${p.name}`}>
                        <td className="num">{i + 1}</td>
                        <td>
                          {p.url ? (
                            <a href={p.url} target="_blank" rel="noreferrer">
                              {p.name}
                            </a>
                          ) : (
                            p.name
                          )}
                        </td>
                        <td className="num">{p.price !== null ? won(p.price) : '-'}</td>
                        <td className="num">{sale ? won(p.sale_price ?? p.price!) : '-'}</td>
                        <td className="num">{sale ? <em className="pm-off">−{num(p.discount_pct!)}%</em> : '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {/* 거른 규칙은 마우스를 올리지 않아도 보이게 (#194 선진 12/31 09:26 고칠 것 2번) */}
          <p className="ts-muted pm-src">
            출처 11번가 · 검색어 "{d.keyword}" · 판매순이지 판매량이 아니고, 쇼핑몰 한 곳이라 시장 전체를 대표하지 않아요.
          </p>
          <p className="ts-muted pm-src">
            {d.dropped_count ? `상품명으로 관련 없는 상품 ${d.dropped_count}개를 뺐어요(일부 섞일 수 있어요). ` : '상품명으로 관련 없는 상품을 뺐어요(일부 섞일 수 있어요). '}
            할인 폭은 정가 대비 할인가로 셌고, 60% 넘는 할인은 뺐어요. 저장하지 않고 열 때마다 불러와요. 행사 계획을 열면 할인 중간값으로 행사가 시작값을 채워요.
          </p>
        </>
      )}
    </section>
  );
}

/**
 * 상품 인텔리전스 › 마케팅 분석 (12/30 혜인): 11번가 상위 상품명에 자주 쓴 말만. 같은 API를 열 때마다 불러요(저장 안 함,
 * 약관 제6조 ④). 어떤 말을 쓰라고 말하지 않아요(PTS §11.2).
 */
export function PromoTags({ itemId, itemName }: { itemId: string; itemName: string }) {
  const s = usePromoMarket(itemId);
  const d = s.state === 'ok' ? s.d : null;
  const time = d?.fetched_at ? new Date(d.fetched_at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : null;
  return (
    // data-no-memo: 11번가 글은 수정 메모로 담지 않아요(브라우저 저장·AI 질문으로 가지 않게, 약관 제6조 ④, #194 선진 12/31 고칠 것 1번).
    <div className="pm-intel" data-no-memo>
      <div className="pm-head">
        <h3>상품명에 자주 쓴 말 · 11번가 {itemName}</h3>
        {time && <span>{time}</span>}
      </div>
      {s.state === 'loading' && <p className="ts-muted">11번가에서 불러오는 중…</p>}
      {s.state === 'error' && <p className="ts-muted">11번가를 불러오지 못했어요.</p>}
      {d && d.status !== 'available' && <p className="ts-muted">{d.na_reason}</p>}
      {d && d.status === 'available' && (
        <>
          {d.tags?.length ? (
            <div className="pm-tags">
              <ul>
                {d.tags.map((t) => (
                  <li key={t.label}>
                    {t.label} <b>{t.count}</b>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="ts-muted">자주 쓴 말이 없어요.</p>
          )}
          <p className="ts-muted small">
            잘 팔리는 순 상위 {d.sample_count}개 상품명에서 센 개수예요.{' '}
            {d.dropped_count ? `상품명으로 관련 없는 상품 ${d.dropped_count}개를 뺐어요(일부 섞일 수 있어요). ` : '상품명으로 관련 없는 상품을 뺐어요(일부 섞일 수 있어요). '}
            쇼핑몰 한 곳 결과라 시장 전체와 다를 수 있어요.
          </p>
        </>
      )}
    </div>
  );
}
