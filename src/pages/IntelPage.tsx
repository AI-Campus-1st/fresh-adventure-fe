// 상품 인텔리전스 (DESIGN v0.7 §14.3) on the real API. Values are shown as the backend returns them (CLAUDE.md).
// Charts: fe #34 chart components (features/intel/IntelCharts.tsx).
// AI 해석: AI01 item_interpretation (be #27), asked with a button (features/research/AiInterpretation.tsx).
// 소싱 등급: SG01 v0.1 (be #28), shown before spec approval with the team's OK (features/intel/GradeSection.tsx).
// Not in this step: 급상승 관심 (MK04 per item), 리서치 이력 (reports API).
import { ItemReports } from '../features/intel/ItemReports';
import { addCandidate, loadCandidates } from '../features/compare/pending';
import { AskAnswer, AskNext, useStartReport } from '../features/ask/AskNext';
import { ToPanel } from '../features/ask/SidePanel';
import { useOpenItems } from '../features/ask/openItems';
import { clearAsk, setAsk, useAsk } from '../features/ask/askState';
import { goLogin, useLogin } from '../features/auth/login';
import { byPrice, listedDay, SUPPLIER_SOURCE, supplierCounts, useSuppliers } from '../features/review/flow';
import type { Focus } from '../features/ask/askPlan';
import { ReportFocus } from '../features/memo/ReportFocus';
import { NextSplit } from '../components/common/NextSplit';
import { toHash } from '../app/router';
import { PageHead } from '../components/common/PageHead';
import { EvidenceTable } from '../features/intel/EvidenceTable';
import { BusinessCharts, SeasonCalendar } from '../features/intel/IntelCharts';
import { BriefIn, OnsetBasis } from '../features/intel/MarketingExtras';
import { pct, period, shippingText, signedPct } from '../features/intel/format';
import { josa } from '../features/briefing/format';
import { PromoTags } from '../features/review/PromoMarket';
import '../features/review/review.css';
import { GradeSection, gradeTitle } from '../features/intel/GradeSection';
import { ItemPicker } from '../features/intel/ItemPicker';
import { ItemPickCard } from '../features/intel/ItemPickCard';
import { AiLead } from '../components/common/AiLead';
import { ItemTitle } from '../features/review/ItemTitle';
import { KpiBoard } from '../features/intel/Kpi';
import { Pending, Section } from '../features/intel/Section';
import { useApi, type Loaded } from '../hooks/useApi';
import '../features/intel/intel.css';
import '../features/research/research.css';
import { AiInterpretation } from '../features/research/AiInterpretation';
import type { MarketMonthlyResponse, OnsetResponse, PriceIndexMonthlyResponse, PricesMonthlyResponse } from '../components/charts';
import type { GradeBody } from '../services/api/gradeTypes';
import type { EvidenceBody, InterestBody, ItemsBody, MarketBody, VolatilityBody } from '../services/api/intelTypes';
import { TourBar } from '../features/tour/TourBar';
import { NoteIcon } from '../components/common/NoteIcon';
import { PdfBlock, PdfButton } from '../components/common/PdfSave';

const OPEN_RULE = '이번 주 브리핑 카드 품목과 최근 7일 안에 AI에게 물어본 품목만 열려요.';
const TITLE = '상품 인텔리전스';
// 질문의 관점 → 표시할 곳 (#202 §3 표, 캔버스 시안 Ask).
const FOCUS_TARGET: Record<Focus, string> = { growth: 'ask-growth', price: 'ask-price', interest: 'ask-interest', season: 'ask-season', supplier: 'ask-supplier' };
const FOCUS_LINK: Record<Focus, string> = { growth: '비즈니스 분석으로 가기', price: '월별 가격 지수로 가기', interest: '마케팅 분석으로 가기', season: '계절성 달력으로 가기', supplier: '공급사 목록으로 가기' };

function LoadError({ what, result }: { what: string; result: Extract<Loaded<unknown>, { state: 'error' }> }) {
  return (
    <p className="load-error" role="alert">
      {what}{josa(what, '을', '를')} 불러오지 못했어요. {result.status === 404 ? '없는 품목이에요.' : `(${result.message})`}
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

  const ask = useAsk();
  const loggedIn = useLogin();
  const sup = useSuppliers(itemId ?? '', null);
  const { start: startReport, err: reportErr } = useStartReport();
  // 12/31 혜인: 열린 품목만 (main #82·#202 §3 '제한 유지'): 이번 주 브리핑 카드 품목 + 최근 7일 AI에게 물어본(리포트) 품목.
  const { ready: openReady, isOpen, brief: briefIds, recent: recentIds } = useOpenItems();
  const openList = list.filter((i) => isOpen(i.item_id));
  const fx = (f: Focus) => (ask.focus === f ? 'ask-focus' : undefined);
  const head = <PageHead icon="telescope.png" title={TITLE} description={null} dataMonth={dataMonth} />;

  // 1/2 혜인(12/31 멘토 '분석 결과 다운로드'): 브라우저 인쇄로 PDF 저장. 접힌 추이 그래프는 인쇄할 때만 펼쳐요(표로 보기는 접힌 채).
  const goItem = (id: string) => {
    clearAsk();
    window.location.hash = toHash('intel', id);
  };
  // 1/2 혜인(품목 선택 강조 시안): 고른 뒤에는 제목 안 품목 이름을 눌러 바꿔요 — 도입 검토 단계 제목과 같은 방식.
  const curName = list.find((i) => i.item_id === itemId)?.item_name_ko ?? null;
  const headPicked =
    curName && items.state === 'ok' ? (
      <PageHead
        icon="telescope.png"
        title={
          <span className="ts-title">
            <ItemTitle itemName={curName} picker={<ItemPicker items={openList} value={itemId && isOpen(itemId) ? itemId : null} onChange={goItem} />} /> {TITLE}
          </span>
        }
        description={null}
        dataMonth={dataMonth}
        aside={
          <PdfButton />
        }
      />
    ) : null;

  const toolbar = (
    <div className="intel-bar">
      {items.state === 'error' ? (
        <LoadError what="품목 목록" result={items} />
      ) : (
        <ItemPicker
          items={openList}
          value={itemId && isOpen(itemId) ? itemId : null}
          onChange={(id) => {
            clearAsk();
            window.location.hash = toHash('intel', id);
          }}
        />
      )}
      {/* 12/31 혜인: 위 '후보 비교에 담기'·'도입 검토하기' 버튼은 뺐어요 — 비교는 질문으로, 도입 검토는 아래 다음 단계에서. */}
    </div>
  );

  if (!itemId) {
    return (
      <>
        {head}
        {items.state === 'error' ? (
          toolbar
        ) : (
          <ItemPickCard
            items={list}
            heading="어떤 품목을 볼까요?"
            sub="품목을 고르면 거래·관심·가격 근거가 바로 나와요."
            isOpen={isOpen}
            brief={briefIds}
            recent={recentIds}
            onPick={goItem}
          />
        )}
      </>
    );
  }

  if (openReady && !isOpen(itemId)) {
    const nm = list.find((i) => i.item_id === itemId)?.item_name_ko ?? itemId;
    return (
      <>
        {head}
        {toolbar}
        <div className="intel-locked">
          <strong>{nm}{josa(nm, '은', '는')} 아직 열리지 않았어요.</strong>
          <p>{OPEN_RULE}</p>
          <button type="button" className="btn primary" onClick={() => startReport(`${nm} 알려 줘`)}>
            AI에게 {nm} 물어보기 →
          </button>
          <span className="small muted">AI가 리포트 구성을 잡으면 {nm} 화면이 열려요.</span>
          {reportErr && <p className="load-error">{reportErr}</p>}
        </div>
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

  // [stem, ending in the middle, ending at the end]: '도매 거래는 +6.1%이고, 관심은 … 10% 낮아요.'
  const summary: Array<[string, string, string]> = [];
  const sentence = () => `${summary.map(([s, mid, end], i) => s + (i < summary.length - 1 ? mid : end)).join(', ')}.`;
  if (m?.status === 'available' && m.growth_pct !== null) summary.push([`도매 거래는 ${signedPct(m.growth_pct)}`, '이고', '예요']);
  if (it?.rel_status === 'available' && it.interest_growth_yoy_rel_pct !== null)
    summary.push([`관심은 작년보다 다른 품목 대비 ${Math.abs(Math.round(it.interest_growth_yoy_rel_pct * 10) / 10)}% ${it.interest_growth_yoy_rel_pct < 0 ? '낮' : '높'}`, '고', '아요']);

  const cands = loadCandidates();
  const showBack = ask.back && cands.length > 1;
  const supRows = byPrice(sup?.data.suppliers ?? []); // 1/2 혜인: ② 공급사 찾기와 같이 등록 단가 낮은 순
  // 로그인 전에는 서버가 목록을 비워 보내요(be #46): 업체 수는 supplier_count·type_counts로(fe #96 민지 1번).
  const { count: supCount, byType } = supplierCounts(sup?.data);
  const supLocked = !loggedIn || !!sup?.data.locked;
  const hasMoq = supRows.some((r) => r.moq); // 실제 목록(be #43)에는 최소 주문이 없어요: 값이 있을 때만 칸을 둬요(fe #96 3번)
  const ship = shippingText(item?.shipping_season ?? null);
  const onsetWeek = onset.state === 'ok' ? onset.body.data.onset_week : null;
  function focusAnswer(): string {
    const nm = `${name}${/[가-힣]$/.test(name) && (name.charCodeAt(name.length - 1) - 0xac00) % 28 !== 0 ? '은' : '는'}`;
    switch (ask.focus) {
      case 'price':
        return `${nm} 가격 변동성이 ${v?.cv_pct != null ? pct(v.cv_pct) : '-'}예요(낮을수록 안정). 같은 달 평년과 비교한 가격 수준은 월별 가격 지수에서 봐요.`;
      case 'interest':
        return `${nm} 지난 3개월 관심이 작년 이맘때보다, 다른 품목과 비교해 ${it?.interest_growth_yoy_rel_pct != null ? signedPct(it.interest_growth_yoy_rel_pct) : '-'}예요.${onsetWeek ? ` 예년엔 ${onsetWeek}주차부터 관심이 오르기 시작해요.` : ''}`;
      case 'growth':
        return `${nm} 도매시장 거래가 직전 12개월보다 ${m?.growth_pct != null ? signedPct(m.growth_pct) : '-'}예요.`;
      case 'season':
        return `${nm} 출하 시기가 ${ship}이고, ${onsetWeek ? `예년엔 ${onsetWeek}주차부터 관심이 오르기 시작해요.` : '관심이 오르기 시작하는 주는 계산되지 않았어요.'} 들일지는 판매가와 매입가로 따져 봐요.`;
      case 'supplier':
        return supCount
          ? !supLocked
            ? `온라인도매시장에 ${name}${josa(name, '을', '를')} 올린 공급사 ${supCount}곳이에요 (등록 단가 낮은 순). 등록가는 판매 희망가라 실제 거래가가 아니에요. 고르는 건 직접 해요.`
            : `${name}${josa(name, '을', '를')} 온라인도매시장에 올린 공급사는 ${supCount}곳이에요. 공급사 이름과 등록가는 로그인하면 보여요.`
          : `${nm} 온라인도매시장에 올린 공급사가 없어요.`;
      default:
        return `${summary.length ? sentence() : ''} 궁금한 부분(가격·시기·관심)을 물으면 그 부분으로 바로 가요.`;
    }
  }
  function focusPeriod(): string {
    switch (ask.focus) {
      case 'price':
        return '가격: KAMIS 도매가격 · 시장 가격은 매입 원가가 아니에요';
      case 'interest':
        return `관심: NAVER 데이터랩 ${it ? period(it.latest_from, it.latest_to) : ''} · 판매량이 아니에요`;
      case 'growth':
        return `거래: aT 공영도매시장 정산 ${m ? period(m.recent_from, m.recent_to) : ''} vs 직전 12개월`;
      case 'season':
        return '출하: KAMIS·도매시장 정산 · 관심 시작 주: NAVER 데이터랩 여러 해 평균';
      case 'supplier':
        return `공급사 목록: ${SUPPLIER_SOURCE} · 등록가 ≠ 거래가`;
      default:
        return dataMonth ? `데이터 기준월 ${dataMonth}` : '';
    }
  }

  return (
    <>
      <TourBar step="intel" itemId={itemId ?? ""} />
      {headPicked ?? head}
      {showBack && (
        <p className="intel-back">
          <a className="btn" href={toHash('compare')} onClick={() => setAsk({ askQ: ask.askQ, focus: ask.focus })}>
            ‹ 후보 비교로 돌아가기 ({cands.map((id) => list.find((i) => i.item_id === id)?.item_name_ko ?? id).join('·')})
          </a>
        </p>
      )}
      {!headPicked && toolbar}

      {/* 12/31 사이드 패널: 질문의 답은 오른쪽 패널에 (질문 → 답 → 품목 카드 순서는 패널 안에서) */}
      {ask.notes.length > 0 && (
        <ToPanel slot="answer">
          <p className="small muted">{ask.notes.join(' · ')}</p>
        </ToPanel>
      )}
      <AskAnswer>
        <p>{focusAnswer()}</p>
        <span className="small muted">{focusPeriod()}</span>
        {ask.focus && (
          <button type="button" className="as-link ask-answer__more" onClick={() => document.getElementById(FOCUS_TARGET[ask.focus as Focus])?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
            {FOCUS_LINK[ask.focus]} ↓
          </button>
        )}
      </AskAnswer>
      {ask.hard && (
        <ToPanel slot="answer">
          <p className="caution">
            <NoteIcon kind="info" />이 질문은 시장 자료 화면만으로는 답하기 어려워요.{' '}
            <button type="button" className="as-link" onClick={() => startReport(ask.askQ)}>
              AI 리포트로 물어보기
            </button>
          </p>
        </ToPanel>
      )}

      {/* 1/2 혜인: 후보 비교처럼 한 줄 요약을 화면 맨 처음에 AI 모양(✦)으로. 품목 이름은 제목에 있어서 카드의 이름 줄은 뺐어요. */}
      <AiLead busy={loading}>{summary.length ? sentence() : loading ? '불러오는 중…' : '요약할 값이 없어요.'}</AiLead>
      <div className="intel-summary" aria-busy={loading}>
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
          <NoteIcon kind="warn" />
          시장 가격은 매입 원가·마진이 아니고, 관심 지수는 판매량이 아니에요.
        </p>
      </div>

      <Section id="sec-biz" title="비즈니스 분석" icon="bar_chart.png">
        {market.state === 'error' && <LoadError what="거래 지표" result={market} />}
        {vol.state === 'error' && <LoadError what="가격 변동성" result={vol} />}
        <div id="ask-growth" className={fx('growth')}>
        <KpiBoard
          cells={[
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
        </div>
        <div id="ask-price" className={fx('price')}>
        <BusinessCharts
          item={item}
          monthly={monthly}
          prices={prices}
          index={index}
          evidence={evidence}
          volumeNaReason={m?.status === 'na' ? (m.na_reason ?? '') : null}
        />
        </div>
      </Section>

      <Section id="sec-mkt" title="마케팅 분석" icon="megaphone.png">
        {interest.state === 'error' && <LoadError what="관심 지표" result={interest} />}
        <BriefIn itemId={itemId} />
        <div id="ask-interest" className={fx('interest')}>
        <KpiBoard
          cells={[
            {
              label: '지속 관심 (3개월)',
              value: it ? (it.rel_status === 'na' || it.interest_growth_yoy_rel_pct === null ? null : signedPct(it.interest_growth_yoy_rel_pct)) : '…',
              naReason: it?.rel_na_reason,
              foot:
                it &&
                `작년 이맘때보다 · 다른 품목 대비${it.yoy_status === 'available' && it.interest_growth_yoy_pct !== null ? ` (원래 값 ${signedPct(it.interest_growth_yoy_pct)}${it.median_yoy_pct != null ? `, 전체 품목 중앙값 ${signedPct(it.median_yoy_pct)}` : ''})` : ''} · ${period(it.latest_from, it.latest_to)}`,
            },
            // No per-item surge API yet: /v1/briefing returns card items only (fe #48, 이선진). DESIGN §7 `-` + reason.
            {
              label: '급상승 관심 (2주)',
              value: null,
              notComputed: true,
              naReason: '품목별 급상승 값은 준비 중이에요. 이번 주 급상승 품목은 이번 주 브리핑에서 볼 수 있어요.',
            },
          ]}
        />
        </div>
        <div id="ask-season" className={fx('season')}>
          <SeasonCalendar item={item} items={items} index={index} onset={onset} />
          <OnsetBasis onset={onset} />
        </div>
        <PromoTags itemId={itemId} itemName={name} />
      </Section>

      {/* 1/2 혜인: AI 해석은 마케팅 분석 바로 뒤 — 숫자를 본 뒤 뜻을 받고 공급사·도입 검토로. */}
      <Section id="sec-ai" title="AI 해석" icon="light_bulb.png">
        <AiInterpretation itemId={itemId} itemName={name} />
      </Section>

      <Section id="sec-supplier" title="공급사" icon="package.png">
        <div id="ask-supplier" className={fx('supplier')}>
          {/* 1/2 혜인: 인텔에서는 등록 단가 낮은 순 3곳만, 나머지는 도입 검토 ② 공급사 찾기에서. 'TOP 3'은 추천 순위처럼 읽혀서 뺐어요(fe #105 민지). */}
          <p className="small muted">{SUPPLIER_SOURCE} · 등록 단가 낮은 순 3곳</p>
          {!sup ? (
            <Pending>공급사 목록을 불러오는 중이에요.</Pending>
          ) : !supCount ? (
            <Pending>온라인도매시장에 이 품목을 올린 공급사가 없어요.</Pending>
          ) : !supLocked ? (
            <>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">공급사</th>
                      <th scope="col">구분 · 지역</th>
                      <th scope="col" className="num">
                        등록가 (1kg 환산)
                      </th>
                      <th scope="col">판매 단위</th>
                      {hasMoq && <th scope="col">최소 주문</th>}
                      <th scope="col">등록일</th>
                    </tr>
                  </thead>
                  <tbody>
                    {supRows.slice(0, 3).map((r) => (
                      <tr key={r.supplier_id} style={r.stale ? { opacity: 0.55 } : undefined}>
                        <th scope="row">{r.supplier_name}</th>
                        <td>
                          {r.supplier_type}
                          {r.region ? ` · ${r.region}` : ''}
                        </td>
                        <td className="num">{r.unit_price != null ? `${r.unit_price.toLocaleString('ko-KR')}원` : '단가 모름'}</td>
                        <td>{r.pack_kg ? `${r.pack_kg}kg 상자` : '—'}</td>
                        {hasMoq && <td>{r.moq ? `${r.moq}kg` : '—'}</td>}
                        <td>{listedDay(r.last_listed_on)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {supRows.length > 3 && (
                <p className="intel-sup-more">
                  나머지 {supRows.length - 3}곳은{' '}
                  <a href={toHash('review', itemId, 'suppliers')}>도입 검토 › 공급사 찾기에서 봐요 →</a>
                </p>
              )}
              <p className="small muted">등록가는 공급사가 올린 판매 희망가예요. 실제 거래가나 견적이 아니에요.{supRows.slice(0, 3).some((r) => r.stale) ? ' 30일 넘은 등록은 흐리게 보여요.' : ''}</p>
            </>
          ) : (
            <div className="ask-lock">
              <div className="ask-lock__blur table-wrap" aria-hidden="true">
                <table className="data-table">
                  <tbody>
                    {/* 로그인 전에는 목록이 비어 와서 자리만 그려요(이름·가격은 서버가 보내지 않아요) */}
                    {Array.from({ length: Math.min(supCount, 3) }, (_, i) => (
                      <tr key={i}>
                        <th>공급사 이름</th>
                        <td>구분</td>
                        <td>00,000원</td>
                        <td>상자</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="ask-lock__over">
                <div className="ask-answer">
                  <p>
                    {name}{josa(name, '을', '를')} 올린 공급사 <b>{supCount}곳</b>
                    {byType.length ? ` · ${byType.map(([t, n]) => `${t} ${n}`).join(' · ')}` : ''}
                  </p>
                  <span className="small muted">공급사 이름과 등록가는 로그인하면 보여요.</span>
                  <button type="button" className="btn primary ask-answer__more" onClick={() => goLogin('supplier')}>
                    로그인하고 공급사 보기
                  </button>
                </div>
              </div>
            </div>
          )}
          <p className="next-action__btns intel-sup-go">
            <a className="btn primary btn-strong" href={toHash('review', itemId, 'target')} aria-label={`${name} 도입 검토`}>
              도입 검토
            </a>
          </p>
        </div>
      </Section>

      {/* 1/2 혜인(12/31 멘토 피드백 '핵심 먼저, 비즈니스·마케팅 분석을 앞에, 레이더는 마지막'): 시장 근거 → AI 해석 → 공급사 → 소싱 지표. DESIGN §14.3 순서도 바꿔야 해요. */}
      <Section id="sec-grade" title={gradeTitle(grade)} icon="gem_stone.png">
        <GradeSection grade={grade} evidence={evidence} />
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
        <ItemReports ids={[itemId]} />
      </Section>

      <NextSplit
        report={{
          icon: 'page_facing_up.png',
          title: '리포트로 정리',
          when: '팀장·회의에 공유할 때, 이 품목에서 본 내용을 보고용 글로 정리해요.',
          children: (
            // 12/31 혜인: 이 화면에서 본 구역·단 메모를 리포트 요청에 담아요 (리포트에서 왔으면 그 리포트 수정).
            <ReportFocus
              screen={`상품 인텔리전스 · ${name}`}
              basketKey={`screen:intel:${itemId}`}
              sections={['비즈니스 분석', '마케팅 분석', 'AI 해석', gradeTitle(grade), '근거 문서']}
              defaultOn={[
                ...(ask.focus === 'price' || ask.focus === 'growth' ? ['비즈니스 분석'] : []),
                ...(ask.focus === 'interest' || ask.focus === 'season' ? ['마케팅 분석'] : []),
              ]}
              head={`${name} 상품 인텔리전스에서 본 내용을 리포트로 정리해 줘.`}
              makeLabel="이 품목 리포트 만들기 →"
              startReport={startReport}
              reportErr={reportErr}
            />
          ),
        }}
        review={{
          icon: 'abacus.png',
          title: '도입 검토',
          when: '공급사를 찾고 원가를 맞춰 볼 때, 판매가와 목표 마진으로 얼마까지 사도 되는지부터 봐요.',
          children: (
            <a className="btn primary btn-strong" href={toHash('review', itemId, 'target')} aria-label={`${name} 도입 검토`}>
              도입 검토
            </a>
          ),
        }}
        pdf={<PdfBlock what={`${name} 상품 인텔리전스 화면을 그대로 파일로 남겨요. 회의 자료에 붙이거나 메일로 보낼 때 써요.`} />}
        foot={
          <>
            아직 고르는 중이면{' '}
            <a href={toHash('compare')} onClick={() => addCandidate(itemId)}>
              다른 후보와 나란히 보기 →
            </a>
          </>
        }
      />
      <ToPanel slot="ask">
        <AskNext view="intel" cur={[itemId]} />
      </ToPanel>
    </>
  );
}
