// 후보 비교 (DESIGN §14.4): chips + `+ 후보 추가` → guide/warn → 8-row table (.cmp-table, one column per candidate)
// → price-index heatmap → research history (pending) → 3 bar charts. No comparison API yet, so each candidate's
// existing GET endpoints are read (features/compare/useCandidates.ts). Values are shown as the backend returns them;
// an empty value stays empty (never 0). Chip order = colour order = column, heatmap row and bar order (DESIGN §8.1).
// 7: the C6 radar overlays the candidates in the same order (DESIGN §8.6·§14.4 7, fe #84), at every V4 stage.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { toHash } from '../app/router';
import { PageHead } from '../components/common/PageHead';
import {
  CompareBar,
  GradeRadar,
  HEATMAP_NOTE,
  PriceIndexHeatmap,
  toCompareBar,
  toPriceIndexHeatmap,
  chartEvidence,
  type CompareMetric,
} from '../components/charts';
import { PALETTE, PALETTE_SOFT } from '../components/charts/theme';
import { useCandidates, type CandidateData } from '../features/compare/useCandidates';
import { GradeBadge, gradeView } from '../features/intel/GradeSection';
import { compareRadar } from '../features/intel/gradeRadar';
import { EVIDENCE_LABEL, INDICATOR_LABEL, pct, shippingText, signedPct, tonnes } from '../features/intel/format';
import { Pending, Section } from '../features/intel/Section';
import { useApi } from '../hooks/useApi';
import type { EvidenceStatus, ItemsBody, ItemSummary } from '../services/api/intelTypes';
import '../features/intel/intel.css';
import '../features/research/research.css';
import '../features/compare/compare.css';

export const MAX_CANDIDATES = 4;

type Cell = { text: ReactNode; note?: string | null };

/** Period of a row's value for one candidate, for BI02 R2 (a row compares only when every period is the same). */
type PeriodOf = (c: CandidateData) => string | null;
/** Shown beside every grade until the spec is approved (#157, main #161). The backend sends the same text in meta.notes. */
export const GRADE_PENDING = '명세 승인 전 · 경계 미확정';

/** The grade API's meta.notes, as on 상품 인텔리전스; GRADE_PENDING until a candidate's grade has loaded. */
export function gradeNotes(cands: (CandidateData | undefined)[]): string[] {
  for (const c of cands) if (c?.grade.state === 'ok' && c.grade.body.meta.notes.length > 0) return c.grade.body.meta.notes;
  return [GRADE_PENDING];
}

const dash = (note?: string | null): Cell => ({ text: '-', note: note ?? null });
const wait: Cell = { text: '…' };

/**
 * The grade row's verdict once a candidate's grade has loaded (main #159 §6, be #37): `inputs_only` drops the row,
 * `score_only` keeps it with the composite score and no badge. null while nothing has loaded (the row stays as before).
 */
export function gradeShown(cands: (CandidateData | undefined)[]): ReturnType<typeof gradeView> | null {
  for (const c of cands) if (c?.grade.state === 'ok') return gradeView(c.grade.body.data.cohort);
  return null;
}

const NF1 = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** §14.4 7 title: `소싱 지표 레이더` once the grade is hidden (as 4-1 `소싱 지표`, v0.7.14), else `소싱 등급 레이더`. */
export function radarTitle(shown: ReturnType<typeof gradeShown>): string {
  return shown && !shown.grade && !shown.score ? '소싱 지표 레이더' : '소싱 등급 레이더';
}

function gradeCell(c: CandidateData | undefined): Cell {
  if (!c || c.grade.state === 'loading') return wait;
  if (c.grade.state === 'error') return dash('등급을 불러오지 못했어요');
  const g = c.grade.body.data;
  if (!gradeView(g.cohort).grade) return g.score === null ? dash(g.na_reason) : { text: `종합 ${NF1.format(g.score)}` };
  if (g.status === 'na' || !g.grade) return { text: <GradeBadge grade={null} />, note: g.na_reason };
  return { text: <GradeBadge grade={g.grade} /> };
}

function evidenceCell(c: CandidateData | undefined): Cell {
  if (!c || c.evidence.state === 'loading') return wait;
  if (c.evidence.state === 'error') return dash('자료 충실도를 불러오지 못했어요');
  const rows = c.evidence.body.data.rows;
  const order: EvidenceStatus[] = ['sufficient', 'partial', 'insufficient', 'not_applicable'];
  const counts = order.map((s) => [s, rows.filter((r) => r.evidence_status === s).length] as const).filter(([, n]) => n > 0);
  const gaps = rows.filter((r) => r.evidence_status === 'insufficient').map((r) => INDICATOR_LABEL[r.indicator_id] ?? r.indicator_id);
  return {
    text: `${counts.map(([s, n]) => `${EVIDENCE_LABEL[s]} ${n}`).join(' · ')} · 출처 ${c.evidence.body.meta.sources.length}`,
    note: gaps.length ? `보강 필요: ${gaps.join(' · ')}` : null,
  };
}

interface Row {
  label: string;
  /** Labels beside the row name (the grade row's "명세 승인 전 · 경계 미확정", ANALYTICS 0.5 §2.8 exception). */
  tag?: (cands: (CandidateData | undefined)[]) => string[];
  cell: (c: CandidateData | undefined, item: ItemSummary | undefined) => Cell;
  /** DQ01 indicator for the per-cell evidence mark (BI02: every cell carries its evidence status). */
  evidenceId?: string;
  period?: PeriodOf;
}

const marketPeriod: PeriodOf = (c) =>
  c.market.state === 'ok' ? `${c.market.body.data.recent_from}~${c.market.body.data.recent_to}` : null;

const GRADE_ROW = '소싱 등급';

export const ROWS: Row[] = [
  { label: GRADE_ROW, tag: gradeNotes, cell: (c) => gradeCell(c) },
  {
    label: '거래 성장률 (12개월)',
    evidenceId: 'bs01',
    period: marketPeriod,
    cell: (c) => {
      if (!c || c.market.state !== 'ok') return c?.market.state === 'error' ? dash('불러오지 못했어요') : wait;
      const d = c.market.body.data;
      return d.status === 'na' || d.growth_pct === null ? dash(d.na_reason) : { text: signedPct(d.growth_pct) };
    },
  },
  {
    label: '최근 12개월 거래량',
    evidenceId: 'bs01',
    period: marketPeriod,
    cell: (c) => {
      if (!c || c.market.state !== 'ok') return c?.market.state === 'error' ? dash('불러오지 못했어요') : wait;
      const d = c.market.body.data;
      return d.status === 'na' || d.recent_12m_tonnes === null ? dash(d.na_reason) : { text: tonnes(d.recent_12m_tonnes) };
    },
  },
  {
    label: '지속 관심 (3개월)',
    evidenceId: 'mk01_rel',
    period: (c) => (c.interest.state === 'ok' ? `${c.interest.body.data.latest_from}~${c.interest.body.data.latest_to}` : null),
    cell: (c) => {
      if (!c || c.interest.state !== 'ok') return c?.interest.state === 'error' ? dash('불러오지 못했어요') : wait;
      const d = c.interest.body.data;
      return d.rel_status === 'na' || d.interest_growth_yoy_rel_pct === null ? dash(d.rel_na_reason) : { text: signedPct(d.interest_growth_yoy_rel_pct) };
    },
  },
  // No per-item surge API yet (same as 상품 인텔리전스): '-' with the reason under the table.
  { label: '급상승 관심 (2주)', cell: () => dash() },
  {
    label: '가격 변동성 (CV)',
    evidenceId: 'bs02',
    period: (c) => (c.vol.state === 'ok' ? `${c.vol.body.data.window_from}~${c.vol.body.data.window_to}` : null),
    cell: (c) => {
      if (!c || c.vol.state !== 'ok') return c?.vol.state === 'error' ? dash('불러오지 못했어요') : wait;
      const d = c.vol.body.data;
      return d.status === 'na' || d.cv_pct === null ? dash(d.na_reason) : { text: pct(d.cv_pct), note: d.caution ? d.caution_reason : null };
    },
  },
  { label: '출하 시기', cell: (_c, item) => ({ text: item ? shippingText(item.shipping_season) : '…' }) },
  { label: '자료 충실도', cell: (c) => evidenceCell(c) },
];

/**
 * Evidence mark for one cell: nothing when sufficient; `근거 일부` / `근거 부족` / `해당 없음` otherwise, with the note in
 * the tooltip. MK01 partial that comes only from the low-volume caution is not shown here (main #119 D2, §5).
 */
function EvidenceMark({ c, indicatorId }: { c: CandidateData | undefined; indicatorId: string }) {
  if (!c || c.evidence.state !== 'ok') return null;
  const badge = chartEvidence(c.evidence.body.data.rows.find((r) => r.indicator_id === indicatorId));
  if (!badge || badge.status === 'sufficient') return null;
  const tip = badge.status === 'partial' ? badge.note : (badge.naReason ?? badge.note);
  return (
    <div className={`cmp-ev cmp-ev--${badge.status}`} title={tip ?? undefined}>
      {EVIDENCE_LABEL[badge.status]}
    </div>
  );
}

/** BI02 R2: the row compares only when every loaded candidate has the same period. */
export function rowComparable(row: Row, cands: (CandidateData | undefined)[]): boolean {
  if (!row.period) return true;
  const periods = cands.map((c) => (c ? row.period!(c) : null)).filter((p): p is string => p !== null);
  return new Set(periods).size <= 1;
}

/** BI02 R7: months with no KAMIS survey in a candidate's heatmap row ('출하 기간 아님' is a normal gap, no warning). */
export function missingPriceMonths(c: CandidateData | undefined): number {
  if (!c || c.index.state !== 'ok') return 0;
  return c.index.body.data.rows.filter((r) => r.status === 'na' && r.na_reason === '조사 가격 없음').length;
}

const colStyle = (i: number) => ({ ['--c' as string]: PALETTE[i], ['--c-soft' as string]: PALETTE_SOFT[i] }) as CSSProperties;

/** Values the warn box names: N/A among the table's indicators (DESIGN §14.4 2: empty values are not 0). */
function naNotes(name: string, c: CandidateData | undefined): string[] {
  if (!c) return [];
  const out: string[] = [];
  const gradeNa = c.grade.state === 'ok' && c.grade.body.data.status === 'na' && gradeView(c.grade.body.data.cohort).grade;
  if (gradeNa && c.grade.state === 'ok') out.push(`${name} 소싱 등급 N/A: ${c.grade.body.data.na_reason ?? ''}`);
  else if (c.market.state === 'ok' && c.market.body.data.status === 'na') out.push(`${name} 거래 지표 N/A: ${c.market.body.data.na_reason ?? ''}`);
  if (c.interest.state === 'ok' && c.interest.body.data.rel_status === 'na') out.push(`${name} 지속 관심 N/A: ${c.interest.body.data.rel_na_reason ?? ''}`);
  if (c.vol.state === 'ok' && c.vol.body.data.status === 'na') out.push(`${name} 가격 변동성 N/A: ${c.vol.body.data.na_reason ?? ''}`);
  return out;
}

function build<P>(make: () => P): { ok: true; props: P } | { ok: false; message: string } {
  try {
    return { ok: true, props: make() };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

const BARS: { metric: CompareMetric; title: string; key: 'market' | 'interest' | 'vol' }[] = [
  { metric: 'growth_pct', title: '거래 성장률', key: 'market' },
  { metric: 'interest_growth_yoy_rel_pct', title: '지속 관심 (3개월)', key: 'interest' },
  { metric: 'cv_pct', title: '가격 변동성', key: 'vol' },
];

export function ComparePage() {
  const items = useApi<ItemsBody>('/items');
  const [ids, setIds] = useState<string[]>([]);
  const data = useCandidates(ids);

  const list = items.state === 'ok' ? items.body.data : [];
  const byId = new Map(list.map((i) => [i.item_id, i]));
  const name = (id: string) => byId.get(id)?.item_name_ko ?? id;

  const add = (id: string) => setIds((cur) => (cur.includes(id) || cur.length >= MAX_CANDIDATES ? cur : [...cur, id]));
  const remove = (id: string) => setIds((cur) => cur.filter((x) => x !== id));

  const cands = ids.map((id) => data[id]);
  const allOk = (key: keyof CandidateData) => cands.every((c) => c?.[key].state === 'ok');
  /** First load error among the candidates for these parts, so a failed request shows an error, not "불러오는 중…". */
  const failed = (...keys: (keyof CandidateData)[]): string | null => {
    for (const [k, c] of cands.entries()) {
      for (const key of keys) {
        const part = c?.[key];
        if (part?.state === 'error') return `${name(ids[k]!)}: ${part.message}`;
      }
    }
    return null;
  };

  const heat = useMemo(
    () =>
      ids.length >= 2 && allOk('index')
        ? build(() => toPriceIndexHeatmap(cands.map((c) => (c!.index as { state: 'ok'; body: Parameters<typeof toPriceIndexHeatmap>[0][number] }).body), { testId: 'cmp-c3' }))
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ids, data],
  );
  const bars = useMemo(
    () =>
      BARS.map((b) => ({
        ...b,
        built:
          ids.length >= 2 && allOk(b.key) && allOk('evidence')
            ? build(() =>
                toCompareBar(
                  cands.map((c) => ({
                    resp: (c![b.key] as { state: 'ok'; body: never }).body,
                    evidenceRows: c!.evidence.state === 'ok' ? c!.evidence.body.data.rows : [],
                  })),
                  b.metric,
                  { testId: `cmp-${b.metric}` },
                ),
              )
            : null,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ids, data],
  );

  // The radar waits for every /grade and every /evidence (a failed /evidence only keeps the `근거 일부` mark).
  const radar = useMemo(
    () =>
      ids.length >= 2 && allOk('grade') && cands.every((c) => c?.evidence.state !== 'loading')
        ? compareRadar(
            cands.map((c) => ({
              grade: (c!.grade as { state: 'ok'; body: Parameters<typeof compareRadar>[0][number]['grade'] }).body,
              evidence: c!.evidence.state === 'ok' ? c!.evidence.body : null,
            })),
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ids, data],
  );

  const shown = gradeShown(cands);
  // inputs_only: no grade row at all (main #159 §6 (b)); the reason goes under the table.
  const rows = shown && !shown.grade && !shown.score ? ROWS.filter((r) => r.label !== GRADE_ROW) : ROWS;
  const notComparable = rows.filter((r) => !rowComparable(r, cands));
  const warns = [
    ...ids.flatMap((id) => naNotes(name(id), data[id])),
    ...notComparable.map((r) => `${r.label}: 후보끼리 기간이 달라 이 행은 비교할 수 없어요`),
    ...ids.flatMap((id) => {
      const n = missingPriceMonths(data[id]);
      return n ? [`${name(id)} 월별 가격 지수: 조사 가격이 없는 달이 ${n}개 있어요`] : [];
    }),
  ];
  const free = list.filter((i) => !ids.includes(i.item_id));

  return (
    <>
      <PageHead icon="balance_scale.png" title="후보 비교" description="2–4개 품목을 같은 관찰 기간과 단위로 비교해요." />

      <div className="cmp-pickbar">
        {ids.map((id, i) => (
          <span key={id} className="cmp-chip">
            <i className="cmp-chip__dot" style={{ background: PALETTE[i] }} aria-hidden="true" />
            {name(id)}
            <button type="button" className="cmp-chip__x" onClick={() => remove(id)} aria-label={`${name(id)} 빼기`}>
              ×
            </button>
          </span>
        ))}
        {ids.length < MAX_CANDIDATES ? (
          <label className="cmp-add">
            <span className="sr-hide">후보 추가</span>
            <select value="" onChange={(e) => e.target.value && add(e.target.value)} aria-label="후보 추가">
              <option value="">+ 후보 추가</option>
              {(['Fruit', 'Vegetable'] as const).map((grp) => (
                <optgroup key={grp} label={grp === 'Fruit' ? '과일' : '채소'}>
                  {free
                    .filter((i) => i.item_group === grp)
                    .map((i) => (
                      // No grade tag here: every grade must carry GRADE_PENDING (main #161), which does not fit an option.
                      <option key={i.item_id} value={i.item_id}>
                        {i.item_name_ko}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
        ) : null}
        {ids.length ? (
          <button type="button" className="btn" onClick={() => setIds([])}>
            모두 빼기
          </button>
        ) : null}
      </div>

      {items.state === 'error' ? <p className="load-error">품목 목록을 불러오지 못했어요. ({items.message})</p> : null}

      {ids.length < 2 ? (
        <Pending>비교할 품목을 2개 이상 골라 주세요. 최대 {MAX_CANDIDATES}개까지 나란히 볼 수 있어요.</Pending>
      ) : (
        <>
          {warns.length ? (
            <div className="caution-list">
              {warns.map((w) => (
                <p key={w} className="caution">
                  <span className="caution__badge">주의</span>
                  <span>{w}</span>
                </p>
              ))}
              <p className="small muted">빈 값은 0으로 채우지 않아요.</p>
            </div>
          ) : null}

          <Section id="cmp-table" title="비교표" icon="balance_scale.png">
            <div className="table-wrap">
              <table className="data-table cmp-table">
                <thead>
                  <tr>
                    <th scope="col" className="cmp-label">
                      지표
                    </th>
                    {ids.map((id, i) => (
                      <th key={id} scope="col" className="cmp-col" style={colStyle(i)}>
                        <a href={toHash('intel', id)}>{name(id)}</a>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const ok = rowComparable(r, cands);
                    return (
                      <tr key={r.label} className={ok ? undefined : 'cmp-row--na'}>
                        <th scope="row">
                          {r.label}
                          {r.tag
                            ? r.tag(cands).map((t) => (
                                <div key={t}>
                                  <span className="sim-label">{t}</span>
                                </div>
                              ))
                            : null}
                          {ok ? null : <div className="cmp-row-tag">비교 불가</div>}
                        </th>
                        {ids.map((id, i) => {
                          const c = data[id];
                          const cell = r.cell(c, byId.get(id));
                          return (
                            <td key={id} className="cmp-col" style={colStyle(i)}>
                              {cell.text}
                              {cell.note ? <div className="cmp-note">{cell.note}</div> : null}
                              {r.evidenceId ? <EvidenceMark c={c} indicatorId={r.evidenceId} /> : null}
                              {!ok && c && r.period ? <div className="cmp-note">{r.period(c)}</div> : null}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="small muted">
              급상승 관심 (2주)은 품목별 값이 준비 중이에요. 이번 주 급상승 품목은 AI 소싱 브리핑에서 볼 수 있어요.{' '}
              {shown && !shown.grade
                ? `${shown.reason}.`
                : '소싱 등급은 등급을 받은 품목 안의 상대 위치이고, 명세 승인 전·경계 미확정 값이에요.'}
            </p>
          </Section>

          <Section id="cmp-heat" title="월별 가격 지수" icon="bar_chart.png">
            <p className="small muted">{HEATMAP_NOTE}</p>
            {failed('index') ? (
              <p className="load-error">월별 가격 지수를 불러오지 못했어요. ({failed('index')})</p>
            ) : !heat ? <p className="muted small">불러오는 중…</p> : heat.ok ? <PriceIndexHeatmap {...heat.props} /> : <p className="load-error">히트맵을 그리지 못했어요. ({heat.message})</p>}
          </Section>

          <Section id="cmp-history" title="리서치 이력 비교" icon="flashlight.png">
            <Pending>고른 품목이 나온 리포트는 리포트 API가 준비되면 보여요.</Pending>
          </Section>

          <Section id="cmp-charts" title="지표 비교" icon="bar_chart.png">
            {bars.map((b) => (
              <div key={b.metric} className="chart-block">
                <h3 className="chart-block__title">{b.title}</h3>
                {failed(b.key, 'evidence') ? (
                  <p className="load-error">불러오지 못했어요. ({failed(b.key, 'evidence')})</p>
                ) : !b.built ? (
                  <p className="muted small">불러오는 중…</p>
                ) : b.built.ok ? (
                  <CompareBar {...b.built.props} />
                ) : (
                  <p className="load-error">그리지 못했어요. ({b.built.message})</p>
                )}
              </div>
            ))}
          </Section>

          <Section id="cmp-radar" title={radarTitle(shown)} icon="gem_stone.png">
            {failed('grade') ? (
              <p className="load-error">불러오지 못했어요. ({failed('grade')})</p>
            ) : !radar ? (
              <p className="muted small">불러오는 중…</p>
            ) : radar.ok ? (
              <GradeRadar {...radar.props} />
            ) : (
              <p className="load-error">레이더를 그리지 못했어요. ({radar.message})</p>
            )}
          </Section>
        </>
      )}
    </>
  );
}
