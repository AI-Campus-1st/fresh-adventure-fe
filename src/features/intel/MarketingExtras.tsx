// 1/2 혜인: 상품 인텔리전스 마케팅 분석에 더한 두 줄. 둘 다 be가 준 값을 그대로 보여 줘요(계산·판단 없음).
// - BriefIn: 이 품목이 이번 주 브리핑 카드에 들어 있으면 한 줄. 카드는 3개까지라 '없다'는 말은 하지 않아요.
// - OnsetBasis: 관심 시작 주의 근거 — 쇼핑·검색 관심 시작 주와 몇 해 중 몇 해가 그 시기였는지 (DATA_SPEC §5.5 years_in_window).
import { toHash } from '../../app/router';
import { isoWeekThursday, weekOfMonthLabel, type OnsetResponse } from '../../components/charts';
import type { Loaded } from '../../hooks/useApi';
import { useBriefing } from '../briefing/useBriefing';
import { SIGNAL_TITLE } from '../briefing/signals';

export function BriefIn({ itemId }: { itemId: string }) {
  const b = useBriefing();
  if (b.state !== 'ok') return null;
  const d = b.body.data;
  const keys = ['interest_surge', 'upcoming_season', 'growth_with_interest'] as const;
  const hits = keys.filter((k) => (d[k].items ?? []).some((i) => i.item_id === itemId));
  if (!hits.length) return null;
  const up = (d.upcoming_season.items ?? []).find((i) => i.item_id === itemId);
  return (
    <p className="brief-in">
      <span className="brief-in__tag">이번 주 브리핑</span>
      {hits.map((k) => `‘${SIGNAL_TITLE[k]}’`).join('·')}에 들어 있어요
      {up?.weeks_ahead ? ` (관심이 오르기 시작하는 때까지 ${up.weeks_ahead}주)` : ''}.{' '}
      <a href={toHash('ai')}>브리핑에서 보기</a>
    </p>
  );
}

type OnsetFull = {
  shop_onset_week?: number | null;
  search_onset_week?: number | null;
  years_total?: number | null;
  years_in_window?: number | null;
};

export function onsetBasisText(d: OnsetFull & { status: string }, baseYear: number): string | null {
  if (d.status !== 'available' || !Number.isInteger(baseYear)) return null;
  const wk = (w: number | null | undefined) => {
    if (!w) return null;
    const t = isoWeekThursday(baseYear, w);
    return `${t.getUTCMonth() + 1}월 ${weekOfMonthLabel(t.getUTCDate())}`;
  };
  const parts = [
    wk(d.shop_onset_week) && `쇼핑 관심 ${wk(d.shop_onset_week)}`,
    wk(d.search_onset_week) && `검색 관심 ${wk(d.search_onset_week)}`,
  ].filter(Boolean);
  const yrs = d.years_total && d.years_in_window != null ? `${d.years_total}년 중 ${d.years_in_window}년은 철이 시작될 무렵 관심이 오르기 시작했어요.` : '';
  if (!parts.length && !yrs) return null;
  return `관심 시작 근거: ${parts.join(' · ')}${parts.length ? '부터 올라요. ' : ''}${yrs}`.trim();
}

export function OnsetBasis({ onset }: { onset: Loaded<OnsetResponse> }) {
  if (onset.state !== 'ok') return null;
  const d = onset.body.data as OnsetResponse['data'] & OnsetFull;
  const t = onsetBasisText(d, Number((onset.body.meta.as_of ?? '').slice(0, 4)));
  return t ? <p className="small muted onset-basis">{t}</p> : null;
}
