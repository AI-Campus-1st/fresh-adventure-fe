// Opened briefing card (DESIGN v0.7.1 §14.1 row 4, §14.2): four tabs including 확인 사항 (evidence gap), × / Esc to close.
// Basis, evidence table, boundary and low-volume notes, items that cannot be judged and shipping months live here,
// never on the card face (DESIGN §7).
import { useEffect, useRef, type ReactElement } from 'react';
import { toHash } from '../../app/router';
import type { BriefingData } from '../../services/api/briefingTypes';
import { signedPct } from '../intel/format';
import {
  monthSpan,
  multipleText,
  SEASON_BADGE_HELP,
  SEASON_BADGE_TEXT,
  shippingMonthsText,
  weekLabel,
  weekSpan,
  weeksAheadText,
} from './format';
import { SIGNAL_TITLE, TAB_ORDER, naText, type SignalKey } from './signals';

const BOUNDARY_GROWTH = '경계 품목 · 값이 0에 가까워 다음 계산에서 바뀔 수 있어요';
const BOUNDARY_SURGE = '경계 품목 · 기준(1.6배)에 가까워 다음 주 계산에서 빠질 수 있어요';
const LOW_VOLUME = '관심도가 평소보다 낮은 시기와 비교해서 값이 크게 흔들릴 수 있어요';
const NO_ITEMS = '이번 주에는 이 조건에 맞는 품목이 없어요.';

const ItemLink = ({ id, name }: { id: string; name: string }) => <a href={toHash('intel', id)}>{name}</a>;

function SurgeBody({ b }: { b: BriefingData }) {
  const s = b.interest_surge;
  return (
    <>
      <p className="sig-basis">
        기준: 다른 품목 대비 관심의 최근 2주 평균 ÷ 직전 12주 평균 1.6배 이상 · {weekSpan(s.reference_weeks)}
      </p>
      {s.status === 'na' ? (
        <p className="sig-none">{naText('interest_surge', b)}</p>
      ) : s.items.length === 0 ? (
        <p className="sig-none">{NO_ITEMS}</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>품목</th>
                <th className="num">최근 2주 ÷ 직전 12주</th>
                <th>출하 배지</th>
                <th>비고</th>
              </tr>
            </thead>
            <tbody>
              {s.items.map((i) => (
                <tr key={i.item_id}>
                  <td>
                    <ItemLink id={i.item_id} name={i.item_name_ko} />
                  </td>
                  <td className="num">{multipleText(i.multiple)}</td>
                  <td>{i.season_badge ? `${SEASON_BADGE_TEXT[i.season_badge]} · ${SEASON_BADGE_HELP[i.season_badge]}` : '-'}</td>
                  <td>
                    {i.boundary ? <span className="boundary">{BOUNDARY_SURGE}</span> : null}
                    {i.caution ? <span className="sig-caution">{LOW_VOLUME}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ul className="sig-notes">
        <li>예년 같은 주와 비교해 매년 반복되는 계절 상승을 빼고, 16개 품목 중앙값으로 나눠 다른 품목과 비교해요.</li>
        <li>모든 품목의 관심이 예년보다 낮아서 "예년의 n배"로 읽으면 안 돼요. 배수는 다른 품목과 비교한 값의 변화예요.</li>
        <li>왜 올랐는지는 데이터에 없어요. 관심 지수는 판매량이 아니에요.</li>
      </ul>
    </>
  );
}

function SeasonBody({ b }: { b: BriefingData }) {
  const s = b.upcoming_season;
  return (
    <>
      <p className="sig-basis">
        기준: 예년에 관심이 오르기 시작한 주(과거 연도 중앙값)가 앞으로 1~12주 안 · {weekLabel(s.reference_week)} 기준
      </p>
      {s.status === 'na' ? (
        <p className="sig-none">{naText('upcoming_season', b)}</p>
      ) : s.items.length === 0 ? (
        <p className="sig-none">{NO_ITEMS}</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>품목</th>
                <th>예년 상승 시작</th>
                <th>시작까지</th>
                <th>출하 시기</th>
              </tr>
            </thead>
            <tbody>
              {s.items.map((i) => (
                <tr key={i.item_id}>
                  <td>
                    <ItemLink id={i.item_id} name={i.item_name_ko} />
                  </td>
                  <td>
                    {i.onset_week}주 <span className="small">({i.onset_basis === 'search' ? '검색' : '쇼핑 클릭'} 기준)</span>
                  </td>
                  <td>
                    <b>{weeksAheadText(i.weeks_ahead)}</b>
                  </td>
                  <td>출하 시기: {shippingMonthsText(i.shipping)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ul className="sig-notes">
        <li>카드는 관심 기준이에요. 관심이 출하보다 먼저 오르면 준비할 시간이 생겨요.</li>
        <li>과거 연도의 상승 시작 주 중앙값이라, 올해 수요를 예측하지 않아요. 4주 안이면 '지금 준비'로 보여요.</li>
        <li>해마다 시작 주가 일정하지 않은 품목은 빠져요.</li>
      </ul>
    </>
  );
}

function GrowthBody({ b }: { b: BriefingData }) {
  const s = b.growth_with_interest;
  return (
    <>
      <p className="sig-basis">
        기준: 도매 거래량 성장률 &gt; 0 이고 관심(다른 품목 대비) &gt; 0, 관심 높은 순 최대 3개 · 시장 {monthSpan(s.market_period)}
        (12개월) · 관심 {monthSpan(s.interest_period)}(3개월)
      </p>
      {s.status === 'na' ? (
        <p className="sig-none">{naText('growth_with_interest', b)}</p>
      ) : s.items.length === 0 && s.not_judged.length === 0 ? (
        <p className="sig-none">{NO_ITEMS}</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>품목</th>
                <th className="num">도매 거래량 성장</th>
                <th className="num">관심 (다른 품목 대비)</th>
                <th>비고</th>
              </tr>
            </thead>
            <tbody>
              {s.items.map((i) => (
                <tr key={i.item_id}>
                  <td>
                    <ItemLink id={i.item_id} name={i.item_name_ko} />
                  </td>
                  <td className="num">{signedPct(i.market_growth_pct)}</td>
                  <td className="num">{signedPct(i.rel_interest_growth_pct)}</td>
                  <td>
                    {i.boundary ? <span className="boundary">{BOUNDARY_GROWTH}</span> : null}
                    {i.caution ? <span className="sig-caution">{LOW_VOLUME}</span> : null}
                  </td>
                </tr>
              ))}
              {s.not_judged.length > 0 && (
                <tr className="sig-group">
                  <td colSpan={4}>판단할 수 없는 품목</td>
                </tr>
              )}
              {s.not_judged.map((i) => (
                <tr key={i.item_id} className="sig-judge">
                  <td>
                    <ItemLink id={i.item_id} name={i.item_name_ko} />
                  </td>
                  <td className="num">{i.market_growth_pct === null ? '-' : signedPct(i.market_growth_pct)}</td>
                  <td className="num">{i.rel_interest_growth_pct === null ? '-' : signedPct(i.rel_interest_growth_pct)}</td>
                  <td>판단할 수 없는 품목 · {i.na_reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ul className="sig-notes">
        <li>두 지표의 기간이 달라요. 시장은 최근 12개월, 관심은 최근 3개월이에요.</li>
        <li>관심은 작년보다 늘었다는 뜻이 아니라, 다른 품목보다 덜 줄었거나 더 늘었다는 뜻이에요.</li>
      </ul>
    </>
  );
}

function GapBody({ b }: { b: BriefingData }) {
  const s = b.evidence_gap;
  return (
    <>
      <p className="sig-basis">기준: 이번 주 다른 신호에 오른 품목 중 근거가 일부이거나 부족한 품목, 판단할 수 없는 품목</p>
      {s.status === 'na' ? (
        <p className="sig-none">{naText('evidence_gap', b)}</p>
      ) : s.items.length === 0 ? (
        <p className="sig-none">{NO_ITEMS}</p>
      ) : (
        <ul className="sig-gaps">
          {s.items.map((i) => (
            <li key={`${i.item_id}-${i.rule}`}>
              <ItemLink id={i.item_id} name={i.item_name_ko} /> · {i.missing}
            </li>
          ))}
        </ul>
      )}
      <ul className="sig-notes">
        <li>빈 값은 0으로 채우지 않아요. 근거가 확보되기 전에는 판단을 보류해요.</li>
      </ul>
    </>
  );
}

const BODY: Record<SignalKey, (p: { b: BriefingData }) => ReactElement> = {
  interest_surge: SurgeBody,
  upcoming_season: SeasonBody,
  growth_with_interest: GrowthBody,
  evidence_gap: GapBody,
};

interface SignalDetailProps {
  briefing: BriefingData;
  open: SignalKey;
  onTab: (k: SignalKey) => void;
  onClose: () => void;
}

export function SignalDetail({ briefing, open, onTab, onClose }: SignalDetailProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const Body = BODY[open];
  return (
    <section ref={ref} tabIndex={-1} className={`sig-expanded sig-${open}`} aria-label={`${SIGNAL_TITLE[open]} 브리핑 상세`}>
      <div className="sig-exp-top">
        <nav className="sig-tabs" aria-label="브리핑 신호">
          {TAB_ORDER.map((k) => (
            <button
              key={k}
              type="button"
              className={k === open ? 'active' : undefined}
              aria-current={k === open ? 'true' : undefined}
              onClick={() => onTab(k)}
            >
              {SIGNAL_TITLE[k]}
            </button>
          ))}
        </nav>
        <button type="button" className="sig-close" onClick={onClose}>
          × 닫기
        </button>
      </div>
      <h3 className="sig-exp-title">{SIGNAL_TITLE[open]}</h3>
      <Body b={briefing} />
    </section>
  );
}
