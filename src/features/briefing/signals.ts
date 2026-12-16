// Briefing signal labels, card order and the example questions under the question box (DESIGN v0.7.1 §14.1).
// Card titles follow DESIGN v0.7 §6 (short names, main #136); one place to change.
import type { BriefingData } from '../../services/api/briefingTypes';
import { josa } from './format';

export type SignalKey = 'interest_surge' | 'upcoming_season' | 'growth_with_interest' | 'evidence_gap';

/** Card order is fixed (DESIGN §14.1): 관심 급상승 → 곧 찾는 시기 → 거래 성장·관심 우위. Evidence gap is a detail tab only. */
export const CARD_ORDER: readonly SignalKey[] = ['interest_surge', 'upcoming_season', 'growth_with_interest'];
export const TAB_ORDER: readonly SignalKey[] = [...CARD_ORDER, 'evidence_gap'];

export const SIGNAL_TITLE: Record<SignalKey, string> = {
  interest_surge: '관심 급상승',
  upcoming_season: '곧 찾는 시기',
  growth_with_interest: '거래 성장·관심 우위',
  evidence_gap: '확인 사항',
};

/** Fluent Emoji 3D icons in public/icons (DESIGN §6.1). */
export const SIGNAL_ICON: Partial<Record<SignalKey, string>> = {
  interest_surge: 'rocket',
  upcoming_season: 'telescope',
  growth_with_interest: 'chart_increasing',
};

/** PRD §3 empty-signal copy, one wording for every signal. */
export const EMPTY_SIGNAL = '이번 주에는 이 조건에 맞는 품목이 없어요. [근거 보기]에서 품목별 값을 확인할 수 있어요.';
/** PRD §3 surge-not-computed copy: fallback when the API sends no `na_reason`. */
export const SURGE_NOT_COMPUTED = '비교할 품목이 부족해 이번 주는 계산하지 않았어요';
const NOT_COMPUTED = '이번 주는 계산하지 않았어요';

/** Sentence for a signal with status `na`: the API `na_reason` as is, else the fixed fallback. */
export function naText(key: SignalKey, b: BriefingData): string {
  return b[key].na_reason ?? (key === 'interest_surge' ? SURGE_NOT_COMPUTED : NOT_COMPUTED);
}

const dot = (names: string[]) => names.join('·');

/** Example questions for one signal: text only, built from the item names the API returned. */
export function questionsFor(key: SignalKey, b: BriefingData): string[] {
  switch (key) {
    case 'interest_surge': {
      const names = b.interest_surge.items.map((i) => i.item_name_ko);
      return names.length
        ? [`관심 급상승 품목(${dot(names)})의 근거를 보여 줘`, `${names[0]} 관심이 갑자기 오른 이유를 정리해 줘`]
        : ['관심 급상승은 어떤 기준으로 골라?'];
    }
    case 'upcoming_season': {
      const names = b.upcoming_season.items.map((i) => i.item_name_ko);
      return names.length
        ? [`곧 찾는 시기 품목(${dot(names)})의 준비 시기를 비교해 줘`, `${names[0]} 성수기 전에 확인할 점을 정리해 줘`]
        : ['곧 찾는 시기는 어떤 기준으로 골라?'];
    }
    case 'growth_with_interest': {
      const items = b.growth_with_interest.items;
      const names = items.map((i) => i.item_name_ko);
      if (!names.length) return ['거래 성장·관심 우위는 어떤 기준으로 골라?'];
      const boundary = items.find((i) => i.boundary);
      return [
        `이번 주 '거래 성장·관심 우위' 품목(${dot(names)})의 근거를 비교해 줘`,
        ...(boundary ? [`${boundary.item_name_ko}${josa(boundary.item_name_ko, '이', '가')} 경계 품목인 이유를 알려 줘`] : []),
        `${dot(names)}의 성수기는 언제야?`,
      ];
    }
    case 'evidence_gap': {
      const names = b.evidence_gap.items.map((i) => i.item_name_ko);
      return names.length ? [`${dot(names)}의 근거가 부족한 이유를 보여 줘`] : [];
    }
  }
}

/** Chips under the question box: the open tab's questions, or one per card plus the shipping question when closed. */
export function chipQuestions(open: SignalKey | null, b: BriefingData): string[] {
  if (open) return questionsFor(open, b);
  const firsts = CARD_ORDER.map((k) => questionsFor(k, b)[0]).filter((q): q is string => Boolean(q));
  return [...firsts, '지금 출하 중인 과일 보여 줘'];
}
