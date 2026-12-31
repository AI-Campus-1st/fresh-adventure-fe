// 소싱 기준 충족(Model E)과 소싱 유형 (main #190, be #38). Drawn only when the backend sends them: with be #38 off
// (the default) the fields are missing and nothing here shows. Labels, meanings and notes are the backend's own text.
// The thresholds are exploratory, so `탐색 기준 · 검증 전` always stands beside them. No score, no ranking.
import { RADAR_AXIS_LABEL } from '../../components/charts';
import type { GradeCohort, GradeInputId, ItemGrade, Screening } from '../../services/api/gradeTypes';

type Item = Pick<ItemGrade, 'screening' | 'profile'>;

/** Used when only the profile is on: the backend's label travels with `screening`. */
export const SCREEN_LABEL = '탐색 기준 · 검증 전';
export const screenLabel = (g: Item): string => g.screening?.status_label ?? SCREEN_LABEL;

export function screenShown(cohort: GradeCohort): { screening: boolean; profile: boolean } {
  return { screening: cohort.screening_enabled === true, profile: cohort.profile_enabled === true };
}

/** Percentile names, as on the radar: a high percentile of BS02 means a steady price, so `가격 안정성`. */
const names = (ids: GradeInputId[]): string => ids.map((i) => RADAR_AXIS_LABEL[i]).join(' · ');

/** One line per threshold, highest first: which inputs meet it and which do not. */
export function conditionLines(s: Screening): { threshold: number; passed: GradeInputId[]; failed: GradeInputId[] }[] {
  return [...new Set(s.conditions.map((c) => c.threshold))].map((threshold) => {
    const at = s.conditions.filter((c) => c.threshold === threshold);
    return {
      threshold,
      passed: at.filter((c) => c.passed).map((c) => c.input_id),
      failed: at.filter((c) => !c.passed).map((c) => c.input_id),
    };
  });
}

/** 상품 인텔리전스 4-1, above the radar. An N/A item has neither part; its reason is already in the section head. */
export function ScreeningBlock({ item }: { item: Item }) {
  const { screening: s, profile: p } = item;
  if (!s && !p) return null;
  return (
    <div className="screening" data-testid="screening" data-level={s?.level} data-profile={p?.kind}>
      <div className="screening__head">
        {s ? <b>{s.label}</b> : null}
        {p ? <span className="screening__type">소싱 유형: {p.name}</span> : null}
        <span className="sim-label">{screenLabel(item)}</span>
      </div>
      {s ? (
        <>
          <p className="small">{s.meaning}</p>
          <ul className="screening__conds small">
            {conditionLines(s).map((l) => (
              <li key={l.threshold}>
                <b>백분위 {l.threshold} 이상</b>
                {l.passed.length ? <span>충족: {names(l.passed)}</span> : null}
                {l.failed.length ? <span>미충족: {names(l.failed)}</span> : null}
              </li>
            ))}
          </ul>
          <p className="small muted">백분위가 가장 낮은 지표: {names(s.limiting_inputs)}</p>
        </>
      ) : null}
      {p ? <p className="small muted">{p.note}</p> : null}
    </div>
  );
}

/** Report item line: `기준 충족 이름 · 소싱 유형: 이름`; null when the backend sends neither. */
export function screeningLine(item: Item): string | null {
  const parts = [item.screening?.label, item.profile ? `소싱 유형: ${item.profile.name}` : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}
