// 상품 인텔리전스 (DESIGN v0.7 §14.3) on the real API. Values are shown as the backend returns them (CLAUDE.md).
// Charts: fe #34 chart components (features/intel/IntelCharts.tsx).
// AI 해석: AI01 item_interpretation (be #27), asked with a button (features/research/AiInterpretation.tsx).
// 소싱 등급: SG01 v0.1 (be #28), shown before spec approval with the team's OK (features/intel/GradeSection.tsx).
// Not in this step: 급상승 관심 (MK04 per item), 리서치 이력 (reports API).
import { toHash } from '../app/router';
import { PageHead } from '../components/common/PageHead';
import { EvidenceTable } from '../features/intel/EvidenceTable';
import { BusinessCharts, SeasonCalendar } from '../features/intel/IntelCharts';
import { pct, period, shippingText, signedPct, tonnes } from '../features/intel/format';
import { GradeSection, gradeTitle } from '../features/intel/GradeSection';
import { ItemPicker } from '../features/intel/ItemPicker';
import { KpiBoard } from '../features/intel/Kpi';
import { Pending, Section } from '../features/intel/Section';
import { useApi, type Loaded } from '../hooks/useApi';
import '../features/intel/intel.css';
import '../features/research/research.css';
import { AiInterpretation } from '../features/research/AiInterpretation';
import type { MarketMonthlyResponse, OnsetResponse, PriceIndexMonthlyResponse, PricesMonthlyResponse } from '../components/charts';
import type { GradeBody } from '../services/api/gradeTypes';
import type { EvidenceBody, InterestBody, ItemsBody, MarketBody, VolatilityBody } from '../services/api/intelTypes';

const TITLE = '상품 인텔리전스';
const DESC = '품목 하나의 거래·관심·가격·등급 근거를 한 화면에서 봐요.';

function LoadError({ what, result }: { what: string; result: Extract<Loaded<unknown>, { state: 'error' }> }) {
  return (
    <p className="load-error" role="alert">
      {what}을(를) 불러오지 못했어요. {result.status === 404 ? '없는 품목이에요.' : `(${result.message})`}
    </p>
  );
}

export function IntelPage({ itemId }: { itemId: string | null }) {
  const items = useApi<ItemsBody>('/items');
  const base = itemId ? `/items/${encodeURIComponent(itemId)}` : null;
  const market = useApi<MarketBody>(base && `${base}/market`);
  const vol = useApi<VolatilityBody>(base && `${base}/price-volatility`);
  const interest = useApi<InterestBody>(base && `${base}/interest`);
  const evidence = useApi<EvidenceBody>(base && `${base}/evidence`);
  const monthly = useApi<MarketMonthlyResponse>(base && `${base}/market/monthly`);
  const prices = useApi<PricesMonthlyResponse>(base && `${base}/prices/monthly`);
  const index = useApi<PriceIndexMonthlyResponse>(base && `${base}/price-index/monthly`);
  const onset = useApi<OnsetResponse>(base && `${base}/onset`);
  const grade = useApi<GradeBody>(base && `${base}/grade`);

  const list = items.state === 'ok' ? items.body.data : [];
  const item = list.find((i) => i.item_id === itemId) ?? null;
  const m = market.state === 'ok' ? market.body.data : null;
  const v = vol.state === 'ok' ? vol.body.data : null;
  const it = interest.state === 'ok' ? interest.body.data : null;
  // 데이터 기준월 = last month of the BS01 window (prototype: 2026-10), not the fetch date in meta.as_of.
  const dataMonth = m?.recent_to ?? null;

  const head = <PageHead icon="telescope.png" title={TITLE} description={DESC} dataMonth={dataMonth} />;

  const toolbar = (
    <div className="intel-bar">
      {items.state === 'error' ? (
        <LoadError what="품목 목록" result={items} />
      ) : (
        <ItemPicker items={list} value={itemId} onChange={(id) => (window.location.hash = toHash('intel', id))} />
      )}
      {itemId && (
        <div className="intel-bar__actions">
          <a className="btn" href={toHash('review', itemId)}>
            도입 검토
          </a>
          <a className="btn primary" href={toHash('ai')}>
            이 품목으로 질문하기
          </a>
        </div>
      )}
    </div>
  );

  if (!itemId) {
    return (
      <>
        {head}
        {toolbar}
        <p className="muted">품목을 고르면 거래·관심·가격 근거가 나와요.</p>
      </>
    );
  }

  if (market.state === 'error' && market.status === 404) {
    return (
      <>
        {head}
        {toolbar}
        <LoadError what="품목" result={market} />
      </>
    );
  }

  const loading = [market, vol, interest].some((r) => r.state === 'loading');
  const name = item?.item_name_ko ?? m?.item_name_ko ?? itemId;

  const summary: string[] = [];
  if (m?.status === 'available' && m.growth_pct !== null) summary.push(`거래 성장 ${signedPct(m.growth_pct)}`);
  if (it?.rel_status === 'available' && it.interest_growth_yoy_rel_pct !== null)
    summary.push(`관심(작년 대비)은 다른 품목보다 ${signedPct(it.interest_growth_yoy_rel_pct)}`);

  return (
    <>
      {head}
      {toolbar}

      <div className="intel-summary" aria-busy={loading}>
        <h2 className="intel-summary__name">{name}</h2>
        <p className="intel-summary__line">{summary.length ? `${summary.join(', ')}예요.` : loading ? '불러오는 중…' : '요약할 값이 없어요.'}</p>
        <ul className="intel-summary__meta">
          {m && (
            <li>
              평가 기간 <b>{period(m.previous_from, m.recent_to)}</b>
            </li>
          )}
          {dataMonth && (
            <li>
              데이터 기준월 <b>{dataMonth}</b>
            </li>
          )}
          <li>
            출하 시기 <b>{shippingText(item?.shipping_season ?? null)}</b>
          </li>
        </ul>
        <p className="caution">
          <span className="caution__badge">주의</span>
          등급은 상대 우선순위예요. 시장 가격은 매입 원가·마진이 아니고, 관심 지수는 판매량이 아니에요.
        </p>
      </div>

      <Section id="sec-grade" title={gradeTitle(grade)} icon="gem_stone.png">
        <GradeSection grade={grade} evidence={evidence} />
      </Section>

      {/* DESIGN §14.3 4-2: under the sourcing grade. */}
      <Section id="sec-ai" title="AI 해석" icon="light_bulb.png">
        <AiInterpretation itemId={itemId} itemName={name} />
      </Section>

      <Section id="sec-biz" title="비즈니스 분석" icon="bar_chart.png">
        {market.state === 'error' && <LoadError what="거래 지표" result={market} />}
        {vol.state === 'error' && <LoadError what="가격 변동성" result={vol} />}
        <KpiBoard
          cells={[
            {
              label: '12개월 거래량',
              // status first: 건고추 keeps its volumes in the API as reference values, but BS01 is not computed for it
              // (BUSINESS_ANALYTICS §3.6): '-' with the reason sentence, no badge (DESIGN §7 계산하지 않는 값, main #132).
              value: m ? (m.status === 'na' || m.recent_12m_tonnes === null ? null : tonnes(m.recent_12m_tonnes)) : '…',
              naReason: m?.na_reason,
              notComputed: m?.status === 'na',
              foot: m && `${period(m.recent_from, m.recent_to)} · 도매시장 정산`,
            },
            {
              label: '거래 성장률',
              value: m ? (m.status === 'na' || m.growth_pct === null ? null : signedPct(m.growth_pct)) : '…',
              naReason: m?.na_reason,
              notComputed: m?.status === 'na',
              foot: m && `직전 12개월(${period(m.previous_from, m.previous_to)})보다`,
            },
            {
              label: '가격 변동성',
              value: v ? (v.status === 'na' || v.cv_pct === null ? null : pct(v.cv_pct)) : '…',
              naReason: v?.na_reason,
              foot: v && `${period(v.window_from, v.window_to)} · 낮을수록 안정${v.caution && v.caution_reason ? ` · ${v.caution_reason}` : ''}`,
            },
          ]}
        />
        <BusinessCharts
          item={item}
          monthly={monthly}
          prices={prices}
          index={index}
          evidence={evidence}
          volumeNaReason={m?.status === 'na' ? (m.na_reason ?? '') : null}
        />
      </Section>

      <Section id="sec-mkt" title="마케팅 분석" icon="megaphone.png">
        {interest.state === 'error' && <LoadError what="관심 지표" result={interest} />}
        <KpiBoard
          cells={[
            {
              label: '지속 관심 (3개월)',
              value: it ? (it.rel_status === 'na' || it.interest_growth_yoy_rel_pct === null ? null : signedPct(it.interest_growth_yoy_rel_pct)) : '…',
              naReason: it?.rel_na_reason,
              foot:
                it &&
                `작년 이맘때보다 · 다른 품목 대비${it.yoy_status === 'available' && it.interest_growth_yoy_pct !== null ? ` (원래 값 ${signedPct(it.interest_growth_yoy_pct)})` : ''} · ${period(it.latest_from, it.latest_to)}`,
            },
            // No per-item surge API yet: /v1/briefing returns card items only (fe #48, 이선진). DESIGN §7 `-` + reason.
            {
              label: '급상승 관심 (2주)',
              value: null,
              notComputed: true,
              naReason: '품목별 급상승 값은 준비 중이에요. 이번 주 급상승 품목은 AI 소싱 브리핑에서 볼 수 있어요.',
            },
          ]}
        />
        <SeasonCalendar item={item} items={items} index={index} onset={onset} />
      </Section>

      <Section id="sec-evidence" title="근거 문서" icon="page_facing_up.png">
        {evidence.state === 'loading' && <p className="muted">불러오는 중…</p>}
        {evidence.state === 'error' && <LoadError what="자료 충실도" result={evidence} />}
        {evidence.state === 'ok' && <EvidenceTable rows={evidence.body.data.rows} />}
        {evidence.state === 'ok' && (
          <p className="small muted">출처: {evidence.body.meta.sources.join(', ') || '—'}</p>
        )}
      </Section>

      <Section id="sec-history" title="리서치 이력·근거" icon="flashlight.png">
        <Pending>이 품목이 나온 리포트는 리포트 API가 준비되면 보여요.</Pending>
      </Section>
    </>
  );
}
