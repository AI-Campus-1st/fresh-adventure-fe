// 리포트 '핵심 숫자' 표 (1/2 혜인, 12/31 멘토 '정량적인 수치·표 보강'). 품목마다 한 줄: 거래 성장률·최근 12개월 거래량·
// 가격 변동성·지속 관심·출하 시기. 값은 상품 인텔리전스·후보 비교와 같은 GET API를 그대로 보여 줘요(다시 계산하지 않아요).
// 리포트를 쓴 때가 아니라 지금 데이터 기준이라 표 아래에 적어요.
import { HEATMAP_NOTE, PriceIndexHeatmap, toPriceIndexHeatmap, type ItemsResponse } from '../../components/charts';
import type React from 'react';
import type { Loaded } from '../../hooks/useApi';
import { useCandidates, type CandidateData } from '../compare/useCandidates';
import { pct, shippingText, signedPct, tonnes } from '../intel/format';
import { compareLead, ROWS } from '../../pages/ComparePage';

type Col = { label: string; cell: (c: CandidateData | undefined) => string };

const okOr = <T,>(p: { state: string; body?: T } | undefined, f: (b: T) => string): string =>
  !p || p.state === 'loading' ? '…' : p.state === 'ok' && p.body ? f(p.body) : '—';

const COLS: Col[] = [
  {
    label: '거래 성장률 (12개월)',
    cell: (c) => okOr(c?.market, (b) => (b.data.status === 'na' || b.data.growth_pct === null ? '—' : signedPct(b.data.growth_pct))),
  },
  {
    label: '최근 12개월 거래량',
    cell: (c) => okOr(c?.market, (b) => (b.data.status === 'na' || b.data.recent_12m_tonnes === null ? '—' : tonnes(b.data.recent_12m_tonnes))),
  },
  {
    label: '가격 변동성',
    cell: (c) => okOr(c?.vol, (b) => (b.data.status === 'na' || b.data.cv_pct === null ? '—' : pct(b.data.cv_pct))),
  },
  {
    label: '지속 관심 (3개월)',
    cell: (c) =>
      okOr(c?.interest, (b) =>
        b.data.rel_status === 'na' || b.data.interest_growth_yoy_rel_pct === null ? '—' : signedPct(b.data.interest_growth_yoy_rel_pct),
      ),
  },
];

export function ReportNumbers({ itemIds, items }: { itemIds: string[]; items: Loaded<ItemsResponse> }) {
  const data = useCandidates(itemIds);
  const list = items.state === 'ok' ? items.body.data : [];
  if (!itemIds.length) return null;
  // 여러 품목이면 후보 비교처럼 항목별 '1위' 칩 (1/2 혜인).
  const nameOf = (id: string) => list.find((x) => x.item_id === id)?.item_name_ko ?? id;
  const { tops } = itemIds.length > 1 ? compareLead(ROWS, itemIds, data, nameOf) : { tops: new Map<string, string[]>() };
  // 월별 가격 지수 그림(도식): 후보 비교·상품 인텔리전스와 같은 히트맵. 다 불러온 뒤에만 그려요.
  const idx = itemIds.map((id) => data[id]?.index);
  let heat: React.ComponentProps<typeof PriceIndexHeatmap> | null = null;
  if (idx.every((p) => p?.state === 'ok')) {
    try {
      heat = toPriceIndexHeatmap(
        idx.map((p) => (p as { state: 'ok'; body: Parameters<typeof toPriceIndexHeatmap>[0][number] }).body),
        { testId: 'rp-heat' },
      );
    } catch {
      heat = null;
    }
  }
  return (
    <>
      <div className="table-wrap">
        <table className="data-table rp-nums">
          <thead>
            <tr>
              <th scope="col">품목</th>
              {COLS.map((c) => (
                <th key={c.label} scope="col" className="num">
                  {c.label}
                </th>
              ))}
              <th scope="col">출하 시기</th>
            </tr>
          </thead>
          <tbody>
            {itemIds.map((id) => {
              const it = list.find((x) => x.item_id === id);
              return (
                <tr key={id}>
                  <th scope="row">{it?.item_name_ko ?? id}</th>
                  {COLS.map((c) => (
                    <td key={c.label} className="num">
                      {c.cell(data[id])}
                      {tops.get(c.label)?.includes(id) && <span className="cmp-top">1위</span>}
                    </td>
                  ))}
                  <td>{it ? shippingText(it.shipping_season) : '…'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small muted">aT 공영도매시장 정산정보 · KAMIS 도매가격 · NAVER DataLab · 지금 데이터 기준이에요. 가격 변동성은 낮을수록 안정적이에요.</p>
      {heat && (
        <div className="rp-heat">
          <h3 className="chart-block__title">월별 가격 지수</h3>
          <p className="small muted">{HEATMAP_NOTE}</p>
          <PriceIndexHeatmap {...heat} />
        </div>
      )}
    </>
  );
}
