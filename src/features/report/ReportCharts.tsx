// 리포트 그래프 (1/2 혜인 "보고서에 시각화 자료가 있는 게 좋잖아"). 새 그래프를 만들지 않고 상품 인텔리전스·후보 비교의
// 차트를 같은 GET API 값으로 다시 그려요(다시 계산하지 않아요). 리포트를 쓴 때가 아니라 지금 데이터 기준이에요.
// - 비즈니스 분석: 품목마다 거래량(막대, 위)·가격(선, 아래)을 같은 달에 맞춰 위아래로 (VolumePriceChart, DESIGN 8.3), 여러 품목이면 나란히
// - 후보 비교(2개 이상): 핵심 숫자 표(1위 칩)·히트맵 — 같은 세 숫자의 막대는 표와 겹쳐서 뺐어요 (1/2)
// - 마케팅 분석: 인텔과 같은 전체 계절성 달력(출하 월·관심 시작·월별 가격·명절)
// - 소싱 지표: 레이더 (품목 하나면 인텔, 여러 개면 후보 비교와 같은 그림)
import { useMemo, type ReactNode } from 'react';
import {
  GradeRadar,
  evidenceRowOf,
  sparseMonthlyPrice,
  toMonthlyPrice,
  toMonthlyVolume,
  toSeasonalityShipping,
  type EvidenceResponse,
  type ItemsResponse,
  type MonthlyPriceLineProps,
  type MonthlyVolumeLineProps,
  type MarketMonthlyResponse,
  type OnsetResponse,
  type PriceIndexMonthlyResponse,
  type PricesMonthlyResponse,
} from '../../components/charts';
import { useApi, type Loaded } from '../../hooks/useApi';
import type { EvidenceBody, MarketBody } from '../../services/api/intelTypes';
import { useCandidates, type CandidateData } from '../compare/useCandidates';
import { SeasonCalendar, volumeInWindow } from '../intel/IntelCharts';
import { VolumePriceChart } from './VolumePriceChart';
import { AiLead } from '../../components/common/AiLead';
import { compareLead, ROWS } from '../../pages/ComparePage';
import { compareRadar, singleRadar } from '../intel/gradeRadar';

function TrendOne({ itemId, items, title, slot }: { itemId: string; items: Loaded<ItemsResponse>; title?: string; slot: number }) {
  const base = `/items/${encodeURIComponent(itemId)}`;
  const market = useApi<MarketBody>(`${base}/market`);
  const monthly = useApi<MarketMonthlyResponse>(`${base}/market/monthly`);
  const prices = useApi<PricesMonthlyResponse>(`${base}/prices/monthly`);
  const index = useApi<PriceIndexMonthlyResponse>(`${base}/price-index/monthly`);
  const evidence = useApi<EvidenceBody>(`${base}/evidence`);
  const item = items.state === 'ok' ? (items.body.data.find((x) => x.item_id === itemId) ?? null) : null;
  const built = useMemo(() => {
    const ok = <T,>(l: Loaded<T>) => (l.state === 'ok' ? l.body : null);
    const mk = ok(market), mm = ok(monthly), pr = ok(prices), ix = ok(index);
    const ev = ok(evidence) as unknown as EvidenceResponse | null;
    if (!mk || !mm || !pr || !ix || evidence.state === 'loading' || evidence.state === 'idle') return null;
    const rows = ix.data.rows;
    if (!rows.length) return { volume: null, price: null, note: '가격 지수 자료가 없어요.' };
    const span = { from: rows[0]!.ym, to: rows[rows.length - 1]!.ym };
    let volume: MonthlyVolumeLineProps | null = null;
    let note: string | null = null;
    // 건고추처럼 BS01이 na면 거래량은 그리지 않아요 (DESIGN §7, 인텔과 같게).
    if (mk.data.status !== 'na') {
      try {
        volume = volumeInWindow(mm, span, toMonthlyVolume(mm, { testId: `rp-c1-${itemId}`, period: span, ...(ev ? { evidence: evidenceRowOf(ev, 'bs01') } : {}) }));
      } catch {
        volume = null;
      }
    }
    let price: MonthlyPriceLineProps | null = null;
    try {
      const shippingMonths = item ? toSeasonalityShipping(item).months : undefined;
      const opts = { period: span, ...(shippingMonths ? { shippingMonths } : {}) };
      const sparse = sparseMonthlyPrice(pr, opts);
      if (sparse) note = sparse.text;
      else price = toMonthlyPrice(pr, { testId: `rp-c2-${itemId}`, ...opts })[0] ?? null;
    } catch {
      price = null;
    }
    return { volume, price, note };
  }, [market, monthly, prices, index, evidence, item, itemId]);
  return (
    <div className="rp-chart" data-testid={`rp-trend-${itemId}`}>
      {title && <h3 className="rp-chart__item">{title}</h3>}
      {!built ? (
        <p className="muted small">불러오는 중…</p>
      ) : (
        <VolumePriceChart volume={built.volume} price={built.price} priceNote={built.note} slot={slot} />
      )}
    </div>
  );
}

/** 비즈니스 분석 아래: 품목마다 거래량(막대)·가격(선)을 한 그래프에. 품목이 여럿이면 나란히 놓아요. */
export function ReportTrend({ itemIds, items, name }: { itemIds: string[]; items: Loaded<ItemsResponse>; name: (id: string) => string }) {
  if (!itemIds.length) return null;
  const multi = itemIds.length > 1;
  return (
    <div className={`rp-charts${multi ? ' rp-charts--grid' : ''}`}>
      {itemIds.map((id, i) => (
        <TrendOne key={id} itemId={id} items={items} slot={multi ? i : 0} {...(multi ? { title: name(id) } : {})} />
      ))}
    </div>
  );
}

const allOk = (cands: (CandidateData | undefined)[], key: keyof CandidateData) => cands.every((c) => c?.[key].state === 'ok');

/** 소싱 지표 위: 레이더. 등급·종합점수는 보이지 않아요(V4 (b)), 세 지표의 백분위만. */
export function ReportRadar({ itemIds }: { itemIds: string[] }) {
  const data = useCandidates(itemIds);
  const cands = itemIds.map((id) => data[id]);
  const ready = itemIds.length > 0 && allOk(cands, 'grade') && cands.every((c) => c?.evidence.state !== 'loading');
  const radar = useMemo(() => {
    if (!ready) return null;
    const list = cands.map((c) => ({
      grade: (c!.grade as { state: 'ok'; body: Parameters<typeof singleRadar>[0] }).body,
      evidence: c!.evidence.state === 'ok' ? c!.evidence.body : null,
    }));
    if (list.length > 1) return compareRadar(list);
    // 등급을 숨긴 이유(서버 display_reason)는 아래 노란 알약 한 곳에만: 차트 출처 줄에서 빼요 (인텔과 같게).
    const g = list[0]!.grade;
    const why = g.data.cohort.display_reason;
    const clean = why ? { ...g, meta: { ...g.meta, notes: g.meta.notes.filter((n) => n !== why) } } : g;
    return singleRadar(clean, list[0]!.evidence);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, itemIds, data]);
  if (!radar || !radar.ok) return null;
  return (
    <div className="rp-radar" data-testid="rp-radar">
      <p className="small muted">{radar.props.cohortSize === null ? '비교한 품목 기준' : `비교한 품목 ${radar.props.cohortSize}개 기준`} · 점수나 순위가 아니에요</p>
      <GradeRadar {...radar.props} noTable noGuide noTooltip />
    </div>
  );
}

function SeasonOne({ itemId, items, title }: { itemId: string; items: Loaded<ItemsResponse>; title?: string }) {
  const base = `/items/${encodeURIComponent(itemId)}`;
  const index = useApi<PriceIndexMonthlyResponse>(`${base}/price-index/monthly`);
  const onset = useApi<OnsetResponse>(`${base}/onset`);
  const item = items.state === 'ok' ? (items.body.data.find((x) => x.item_id === itemId) ?? null) : null;
  return (
    <div className="rp-chart" data-testid={`rp-season-${itemId}`}>
      {title && <h3 className="rp-chart__item">{title}</h3>}
      <SeasonCalendar item={item} items={items} index={index} onset={onset} />
    </div>
  );
}

/** 마케팅 분석 아래: 상품 인텔리전스와 같은 전체 계절성 달력 (1/2 혜인, 간단한 시즌 띠 대신). */
export function ReportSeason({
  itemIds,
  items,
  name,
  asOfLine,
}: {
  itemIds: string[];
  items: Loaded<ItemsResponse>;
  name: (id: string) => string;
  asOfLine?: ReactNode;
}) {
  if (!itemIds.length) return null;
  return (
    <div className="rp-charts" data-testid="report-bands">
      {itemIds.map((id) => (
        <SeasonOne key={id} itemId={id} items={items} {...(itemIds.length > 1 ? { title: name(id) } : {})} />
      ))}
      {asOfLine}
    </div>
  );
}

/** 여러 품목 리포트 맨 위 ✦ 한 줄: 후보 비교와 같은 항목별 1위 문장 (규칙으로 만든 문장, AI 아님). */
export function ReportLead({ itemIds, name }: { itemIds: string[]; name: (id: string) => string }) {
  const data = useCandidates(itemIds);
  if (itemIds.length < 2) return null;
  const { leadLine } = compareLead(ROWS, itemIds, data, name);
  return leadLine ? <AiLead>{leadLine}</AiLead> : null;
}
