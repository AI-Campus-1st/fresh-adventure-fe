// 상품 인텔리전스 4-1 소싱 등급 (DESIGN §14.3; SG01 v0.1, be #28). Big grade badge + meaning + score, then one row per
// input: 지표 · 값 · 방향 안내 · 백분위 · 근거 · 출처 · 기간 (main #119 D8). "백분위 = 등급을 받은 품목 n개 안의 위치"
// sits above the table. MK01 `rel_caution` is not shown here, only in 근거 보기 (main #119 D2), so flag reasons are
// left out. Grade meaning belongs to PTS §8; the backend's notes ("명세 승인 전 · 경계 미확정") stay visible.
// Shown before spec approval with the team's verbal OK (지혜인, 2026-12-16).
// After V4 (main #159 §6 (b), be #37) `cohort.display` is `inputs_only`: no badge, no meaning, no composite score; the
// reason (`display_reason`) takes the badge's place and the per-input table stays (DESIGN v0.7.14 §2.5).
// v0.7.14 (fe #84): the C6 radar sits beside the per-input table (above it at 900px and below), at every V4 stage.
import { useMemo } from 'react';
import { GradeRadar, type EvidenceResponse } from '../../components/charts';
import { axisMarks, evidenceRowOf, radarGuide, RADAR_MARK_LABEL } from '../../components/charts/adapters';
import { InfoTitle } from '../../components/common/InfoTitle';
import type { Loaded } from '../../hooks/useApi';
import type { GradeBody, GradeCohort, GradeComponent, GradeDirection, GradeLevel } from '../../services/api/gradeTypes';
import type { EvidenceBody } from '../../services/api/intelTypes';
import { EVIDENCE_LABEL, pct, period, signedPct } from './format';
import { singleRadar } from './gradeRadar';
import { ScreeningBlock } from './Screening';
import { Pending } from './Section';

/** PTS §8.2 meanings in the screen wording of prototype-v2 (GRADE_MEANING). */
export const GRADE_MEANING: Record<GradeLevel, string> = {
  S: '최우선 검토',
  A: '높은 검토 우선순위',
  B: '일반 검토 우선순위',
  C: '신중한 검토 필요',
  D: '낮은 검토 우선순위',
};

/** Glossy grade chip (DESIGN §5 v0.6): the letter always shows; N/A is a flat dashed chip. */
export function GradeBadge({ grade, large }: { grade: GradeLevel | null; large?: boolean }) {
  const g = grade ?? 'NA';
  return (
    <span className={`grade grade-${g}${large ? ' lg' : ''}`} title={grade ? `소싱 등급 ${grade}: ${GRADE_MEANING[grade]}` : '소싱 등급 N/A'}>
      {grade ?? 'N/A'}
    </span>
  );
}

export const INPUT_NAME: Record<string, string> = {
  bs01: '거래 성장률',
  bs02: '가격 변동성',
  mk01_rel: '지속 관심 (3개월)',
};

/** Said when the backend hides the grade without sending a reason. */
export const GRADE_HIDDEN = '등급과 종합점수는 표시하지 않아요';

/** What the screen may show for a cohort (`display`, main #159 §6); an older backend without `display` means full. */
export function gradeView(cohort: GradeCohort): { grade: boolean; score: boolean; reason: string | null } {
  const d = cohort.display ?? 'full';
  if (d === 'full') return { grade: true, score: true, reason: null };
  // 숨긴 등급 자리에 이유 한 줄 (DESIGN §2.5): 서버 display_reason을 그대로, 없으면 GRADE_HIDDEN (fe #94 리뷰, 민지 1번).
  return { grade: false, score: d === 'score_only', reason: cohort.display_reason || GRADE_HIDDEN };
}

/** Where the percentiles are read from: graded items before V4, compared items once the grade is hidden. */
export function cohortLine(cohort: GradeCohort): string {
  const n = cohort.cohort_size;
  return gradeView(cohort).grade
    ? `등급을 받은 품목 ${n}개 기준 · 세 지표를 같은 비중으로 더해요`
    : `비교한 품목 ${n}개 기준 · 점수나 순위가 아니에요`; // DESIGN §8.6·main #159: 늘 보이게 (fe #94 리뷰, 민지 4번)
}

export const DIRECTION_TEXT: Record<GradeDirection, string> = {
  higher_is_preferred: '높을수록 우선',
  lower_is_preferred: '낮을수록 우선',
};

/** Value as delivered: growth and relative interest with a sign, CV as a level. */
export function valueText(c: GradeComponent): string {
  if (c.value === null) return '-';
  return c.input_id === 'bs02' ? pct(c.value) : signedPct(c.value);
}

const NF1 = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Percentiles to one decimal everywhere (4-1 table, report line), as the API rounds them (be #37 review). */
export const pctText = (p: number): string => NF1.format(p);

/** 4-1 section title: `소싱 지표` under display inputs_only (as be #37 titles the report section `소싱 지표 설명`), else `소싱 등급`. */
export function gradeTitle(grade: Loaded<GradeBody>): string {
  return grade.state === 'ok' && grade.body.data.cohort.display === 'inputs_only' ? '소싱 지표' : '소싱 등급';
}

/** The radar once /grade is in and /evidence has settled (so `· 근거 일부` does not flash in and out). */
function Radar({ grade, evidence }: { grade: GradeBody; evidence: Loaded<EvidenceBody> }) {
  const settled = evidence.state === 'ok' || evidence.state === 'error';
  const built = useMemo(
    () => {
      if (!settled) return null;
      // 등급을 숨긴 이유(서버 display_reason)는 위 알약 한 곳에만 둬요: 차트 아래 출처 줄에서 빼요.
      const why = grade.data.cohort.display_reason;
      const g = why ? { ...grade, meta: { ...grade.meta, notes: grade.meta.notes.filter((n) => n !== why) } } : grade;
      return singleRadar(g, evidence.state === 'ok' ? evidence.body : null);
    },
    [grade, evidence, settled],
  );
  if (!built) return <p className="muted small">불러오는 중이에요.</p>;
  if (!built.ok) return <p className="load-error">레이더를 그리지 못했어요. ({built.message})</p>;
  // 아래 지표 표가 같은 백분위·값을 더 자세히 보여 줘서 '표로 보기'는 빼요 (12/31 혜인).
  return <GradeRadar {...built.props} noTable noGuide noTooltip />;
}

/** 레이더 안내 두 줄 (DESIGN §8.6 '안내 두 줄' 글 그대로), ⓘ 말풍선 안에. */
export function RadarGuideInfo({ n }: { n: number | null }) {
  const [a, b] = radarGuide(n);
  return (
    <ul className="radar-guide-info">
      <li>{a}</li>
      <li>{b}</li>
    </ul>
  );
}

export function GradeSection({ grade, evidence }: { grade: Loaded<GradeBody>; evidence: Loaded<EvidenceBody> }) {
  if (grade.state === 'loading' || grade.state === 'idle') return <p className="muted">불러오는 중이에요.</p>;
  if (grade.state === 'error') {
    return <Pending>{grade.status === 404 ? '이 품목의 소싱 등급 입력이 아직 없어요.' : `소싱 등급을 불러오지 못했어요 (${grade.message}).`}</Pending>;
  }
  const g = grade.body.data;
  const notes = grade.body.meta.notes;
  const view = gradeView(g.cohort);
  const mk01Row = evidence.state === 'ok' ? evidenceRowOf(evidence.body as unknown as EvidenceResponse, 'mk01_rel') : undefined;
  const level = g.status === 'available' && g.grade ? g.grade : null;

  return (
    <div className="grade-sec">
      {view.grade ? (
        <div className="grade__head">
          <GradeBadge grade={level} large />
          <div className="grade__meaning">
            <b>{level ? GRADE_MEANING[level] : '근거 부족 — 등급 미발급'}</b>
            {level && g.score !== null ? (
              <span className="small muted">종합 점수 {NF1.format(g.score)} / 100 · 세 지표 백분위의 평균</span>
            ) : (
              <span className="small">{g.na_reason ?? '등급을 매길 근거가 부족해요.'}</span>
            )}
          </div>
          {notes.map((t) => (
            <span key={t} className="sim-label">
              {t}
            </span>
          ))}
        </div>
      ) : (
        <div className="grade__head grade__head--hidden" data-display={g.cohort.display}>
          {/* 숨긴 이유 한 줄, 작은 글씨 (DESIGN §2.5). 차트 아래 출처 줄에서는 빼서 한 번만 보여요. */}
          {view.reason ? <span className="small muted grade__why">{view.reason}</span> : null}
          {view.score && g.score !== null ? <span className="small muted">종합 점수 {NF1.format(g.score)} / 100</span> : null}
          {g.status === 'na' ? <span className="small">{g.na_reason ?? '입력 지표가 모자라요.'}</span> : null}
        </div>
      )}

      <ScreeningBlock item={g} />

      {/* 12/31 혜인: 레이더 옆 안내 두 줄은 이 줄 끝 ⓘ로 (누르면 아래에 펼쳐져요) */}
      <InfoTitle as="p" className="grade__cohort small muted" title={cohortLine(g.cohort)} label="백분위 설명 보기" info={<RadarGuideInfo n={g.cohort.cohort_size} />} />
      <div className="grade__body">
      <div className="grade__radar">
        <Radar grade={grade.body} evidence={evidence} />
      </div>
      <div className="table-wrap grade__table">
        <table className="data-table grade-table">
          <thead>
            <tr>
              <th scope="col">지표</th>
              <th scope="col">값</th>
              <th scope="col">방향</th>
              <th scope="col">백분위</th>
              <th scope="col">근거</th>
              <th scope="col">출처</th>
              <th scope="col">기간</th>
            </tr>
          </thead>
          <tbody>
            {g.components.map((c) => (
              <tr key={c.input_id}>
                <th scope="row">{INPUT_NAME[c.input_id] ?? c.input_id}</th>
                <td>
                  {valueText(c)}
                  {c.status === 'na' && c.na_reason ? <div className="small muted">{c.na_reason}</div> : null}
                </td>
                <td>{DIRECTION_TEXT[c.direction]}</td>
                <td>{c.percentile === null ? '-' : pctText(c.percentile)}</td>
                <td>
                  {c.evidence_status ? EVIDENCE_LABEL[c.evidence_status] : '-'}
                  {/* 레이더에 툴팁이 없어서 '근거 일부'·'주의'의 서버 이유를 여기 한 줄로 (민지 리뷰 12/31 01:44 2번) */}
                  {(() => {
                    const m = axisMarks(g.flags, c.input_id, mk01Row);
                    return m.marks.length ? (
                      <div className="small muted">
                        {m.marks.map((k) => RADAR_MARK_LABEL[k]).join(' · ')}
                        {/* MK01 주의 이유(rel_caution)는 이 화면에 보이지 않기로 했어요(main #119 D2): 표시만 */}
                        {c.input_id !== 'mk01_rel' && m.markReasons.length ? `: ${m.markReasons.join(' ')}` : ''}
                      </div>
                    ) : null;
                  })()}
                </td>
                <td>{c.source ?? '-'}</td>
                <td>{c.period ? period(c.period.from, c.period.to) : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </div>
      <p className="small muted">
        {view.grade ? '가격 변동성은 낮을수록 백분위가 높아요. 등급은 데이터로 매긴 검토 순서이고, 구매 추천이 아니에요.' : '백분위는 구매 추천이 아니에요.'}
      </p>
    </div>
  );
}
