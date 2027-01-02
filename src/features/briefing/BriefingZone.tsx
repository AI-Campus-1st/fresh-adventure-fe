import { toHash } from '../../app/router';
// 이번 주 브리핑 (DESIGN v0.7.1 §14.1 rows 2–4, §15.1): ⓘ title, summary line, three signal cards in fixed order,
// opened detail with four tabs. Values are the API's (or the recorded example's), shown as delivered.
import { InfoTitle } from '../../components/common/InfoTitle';
import type { BriefingData } from '../../services/api/briefingTypes';
import { signedPct } from '../intel/format';
import { multipleText, SEASON_BADGE_HELP, SEASON_BADGE_TEXT, weekLabel, weeksAheadText } from './format';
import { BriefCharts } from './BriefCharts';
import { SignalDetail } from './SignalDetail';
import { CARD_ORDER, EMPTY_SIGNAL, SIGNAL_ICON, SIGNAL_TITLE, naText, type SignalKey } from './signals';

/** PRD §3: tab header (accepted 2026-12-02) and ⓘ detail, folded together behind the ⓘ (DESIGN v0.7 §14.1). */
const BRIEF_INFO =
  '데이터를 근거로 찾은 이번 주 후보예요. 지금까지의 흐름이라, 앞으로의 판매와는 다를 수 있어요. ' +
  '검색 관심도와 도매 거래량은 판매량이 아니에요. 그래서 이 목록은 구매 추천이 아니라, 살펴볼 후보예요.';

interface Row {
  id: string;
  name: string;
  value: string;
  badge?: { text: string; help: string; end: boolean };
}

function cardRows(key: SignalKey, b: BriefingData): Row[] {
  switch (key) {
    case 'interest_surge':
      return b.interest_surge.items.map((i) => ({
        id: i.item_id,
        name: i.item_name_ko,
        value: multipleText(i.multiple),
        badge: i.season_badge
          ? { text: SEASON_BADGE_TEXT[i.season_badge], help: SEASON_BADGE_HELP[i.season_badge], end: i.season_badge === 'season_end' }
          : undefined,
      }));
    case 'upcoming_season':
      return b.upcoming_season.items.map((i) => ({ id: i.item_id, name: i.item_name_ko, value: weeksAheadText(i.weeks_ahead) }));
    case 'growth_with_interest':
      return b.growth_with_interest.items.map((i) => ({
        id: i.item_id,
        name: i.item_name_ko,
        value: `거래 ${signedPct(i.market_growth_pct)} · 관심 ${signedPct(i.rel_interest_growth_pct)}`,
      }));
    default:
      return [];
  }
}

function SignalCard({ k, b, onOpen }: { k: SignalKey; b: BriefingData; onOpen: () => void }) {
  const rows = cardRows(k, b);
  const na = b[k].status === 'na';
  const icon = SIGNAL_ICON[k];
  return (
    // 캔버스 시안 Home: 품목마다 '도입 검토하기' 버튼이 들어가서 카드는 버튼 대신 눌리는 칸(div)이에요.
    <div
      role="button"
      tabIndex={0}
      className={`sig-card sig-${k}`}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}
      aria-label={`${SIGNAL_TITLE[k]} 브리핑 상세 보기`}
    >
      <h3>
        {icon ? <img className="sig-icon" src={`${import.meta.env.BASE_URL}icons/${icon}.png`} alt="" width={28} height={28} /> : null}
        {SIGNAL_TITLE[k]}
      </h3>
      {rows.length ? (
        <ul className="sig-top">
          {rows.map((r) => (
            <li key={r.id}>
              <span className="sig-nm">
                <span className="sig-nm__text">{r.name}</span>
                {r.badge ? (
                  <span className={`ship-badge${r.badge.end ? ' end' : ''}`} title={r.badge.help}>
                    {r.badge.text}
                  </span>
                ) : null}
              </span>
              <span className="sig-val">{r.value}</span>
              {/* 12/30 혜인: 줄에 올리면 값 자리에 두 버튼 (평소엔 숨김, 터치 기기는 늘 보임) */}
              <span className="sig-acts">
                <a className="sig-go sig-go--intel" href={toHash('intel', r.id)} onClick={(e) => e.stopPropagation()} aria-label={`${r.name} 상품 인텔리전스`}>
                  인텔리전스
                </a>
                <a className="sig-go" href={toHash('review', r.id, 'target')} onClick={(e) => e.stopPropagation()} aria-label={`${r.name} 도입 검토`}>
                  도입 검토
                </a>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <span className="sig-empty">{na ? naText(k, b) : EMPTY_SIGNAL}</span>
      )}
    </div>
  );
}

interface BriefingZoneProps {
  briefing: BriefingData;
  isExample: boolean;
  open: SignalKey | null;
  onOpen: (k: SignalKey | null) => void;
}

export function BriefingZone({ briefing, isExample, open, onOpen }: BriefingZoneProps) {
  return (
    <section className="brief-zone" aria-labelledby="brief-title">
      <div className="brief-head">
        <InfoTitle as="h2" title={<span id="brief-title">이번 주 브리핑</span>} label="설명 보기" info={BRIEF_INFO} />
        <span className="brief-week">{weekLabel(briefing.reference_week)} 기준</span>
      </div>
      {isExample ? (
        <p className="brief-example" role="note">
          <span className="demo-tag">예시 데이터</span>
          브리핑 API 준비 전이라, 지표 문서(MARKETING_ANALYTICS §5)에 기록된 계산 결과로 보여 줘요. 신호마다 기준 시점이 달라요.
        </p>
      ) : null}
      <p className="brief-summary">
        <span aria-hidden="true">✧ </span>
        {briefing.summary}
      </p>
      {open ? (
        <SignalDetail briefing={briefing} open={open} onTab={onOpen} onClose={() => onOpen(null)} />
      ) : (
        <div className="sig-cards">
          {CARD_ORDER.map((k) => (
            <SignalCard key={k} k={k} b={briefing} onOpen={() => onOpen(k)} />
          ))}
        </div>
      )}
      {/* 12/31 민지: 카드 아래 그래프. 예시 데이터는 실제 월별 값과 시점이 달라 그리지 않아요. */}
      {!open && !isExample ? <BriefCharts b={briefing} /> : null}
      {!open ? (
        <p className="brief-foot">
          <button type="button" className="as-link" onClick={() => onOpen('evidence_gap')}>
            확인 사항 보기
          </button>
        </p>
      ) : null}
    </section>
  );
}
