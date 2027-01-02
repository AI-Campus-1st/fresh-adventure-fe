// 후보 비교 (DESIGN §14.4): chips + `+ 후보 추가` → guide/warn → 8-row table (.cmp-table, one column per candidate)
// → price-index heatmap → research history (pending) → 3 bar charts. No comparison API yet, so each candidate's
// existing GET endpoints are read (features/compare/useCandidates.ts). Values are shown as the backend returns them;
// an empty value stays empty (never 0). Chip order = colour order = column, heatmap row and bar order (DESIGN §8.1).
// 7: the C6 radar overlays the candidates in the same order (DESIGN §8.6·§14.4 7, fe #84), at every V4 stage.
import { ItemReports } from '../features/intel/ItemReports';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { CMP_EVT, loadCandidates, saveCandidates } from '../features/compare/pending';
import { AskAnswer, AskNext, useStartReport } from '../features/ask/AskNext';
import { ToPanel } from '../features/ask/SidePanel';
import { useOpenItems } from '../features/ask/openItems';
import { setAsk, useAsk } from '../features/ask/askState';
import { FOCUS_NAMES, josa, type Focus } from '../features/ask/askPlan';
import { useEffect } from 'react';
import { NextSplit } from '../components/common/NextSplit';
import { PdfBlock, PdfButton } from '../components/common/PdfSave';
import { ReportFocus } from '../features/memo/ReportFocus';
import { InfoTitle } from '../components/common/InfoTitle';
import { RadarGuideInfo } from '../features/intel/GradeSection';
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
  RADAR_AXES,
  RADAR_AXIS_LABEL,
  type CompareMetric,
} from '../components/charts';
import type { RadarAxisId } from '../components/charts/types';
import { PALETTE, PALETTE_SOFT } from '../components/charts/theme';
import { useCandidates, type CandidateData } from '../features/compare/useCandidates';
import { GradeBadge, gradeView } from '../features/intel/GradeSection';
import { compareRadar } from '../features/intel/gradeRadar';
import { EVIDENCE_LABEL, INDICATOR_LABEL, pct, shippingText, signedPct, tonnes } from '../features/intel/format';
import { Pending, Section } from '../features/intel/Section';
import { useApi } from '../hooks/useApi';
import type { EvidenceStatus, ItemsBody, ItemSummary } from '../services/api/intelTypes';
import '../features/intel/intel.css';
import '../features/review/review.css';
import { ItemPickCard } from '../features/intel/ItemPickCard';
import { AiLead } from '../components/common/AiLead';
import '../features/research/research.css';
import '../features/compare/compare.css';
import { NoteIcon } from '../components/common/NoteIcon';
import { MemoPin } from '../features/memo/MemoPin';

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
  /** 1/2 혜인: 높을수록 앞서는 행의 서버 값(순위 표시용). 행마다 가장 높은 칸에 '1위', 비교표 위 한 줄에 이름. */
  value?: (c: CandidateData | undefined) => number | null;
  /** 비교표 위 한 줄에 쓰는 짧은 이름. */
  short?: string;
}

/** 1/2: 값이 있는 후보가 2개 이상이고 모두 같지 않을 때, 가장 높은 후보(같으면 모두). 서버 값을 크기 순으로 세울 뿐 새 계산은 없어요. */
export function topIds(values: Array<[string, number | null]>): string[] {
  const has = values.filter((v): v is [string, number] => v[1] !== null && Number.isFinite(v[1]));
  if (has.length < 2) return [];
  const max = Math.max(...has.map((v) => v[1]));
  if (has.every((v) => v[1] === max)) return [];
  return has.filter((v) => v[1] === max).map((v) => v[0]);
}

const marketPeriod: PeriodOf = (c) =>
  c.market.state === 'ok' ? `${c.market.body.data.recent_from}~${c.market.body.data.recent_to}` : null;


/** 1/2: 항목별 1위 칸과 맨 위 한 줄. 후보 비교와 리포트(여러 품목)가 같이 써요. 서버 값을 크기 순으로 세울 뿐 새 계산은 없어요. */
export function compareLead(
  rows: Row[],
  ids: string[],
  data: Record<string, CandidateData>,
  name: (id: string) => string,
): { tops: Map<string, string[]>; leadLine: string | null } {
  const cands = ids.map((id) => data[id]);
  const tops = new Map<string, string[]>();
  for (const r of rows) if (r.value && rowComparable(r, cands)) tops.set(r.label, topIds(ids.map((id) => [id, r.value!(data[id])])));
  const leadParts = rows
    .filter((r) => r.short && (tops.get(r.label)?.length ?? 0) > 0)
    .map((r) => ({ what: r.short!, who: tops.get(r.label)!.map(name).join('·') }));
  const leadLine: string | null = !leadParts.length
    ? null
    : leadParts.length > 1 && leadParts.every((p) => p.who === leadParts[0]!.who)
      ? `${leadParts.map((p) => p.what).join('과 ')} 모두 ${josa(leadParts[0]!.who, '이', '가')} 가장 높아요.`
      : leadParts.map((p, i) => `${josa(p.what, '은', '는')} ${i === leadParts.length - 1 ? josa(p.who, '이', '가') + ' 가장 높아요.' : p.who + ','}`).join(' ');
  return { tops, leadLine };
}

const GRADE_ROW = '소싱 등급';

export const ROWS: Row[] = [
  { label: GRADE_ROW, tag: gradeNotes, cell: (c) => gradeCell(c) },
  {
    label: '거래 성장률 (12개월)',
    short: '거래 성장률',
    value: (c) => (c?.market.state === 'ok' && c.market.body.data.status !== 'na' ? c.market.body.data.growth_pct : null),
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
    short: '지속 관심',
    value: (c) =>
      c?.interest.state === 'ok' && c.interest.body.data.rel_status !== 'na' ? c.interest.body.data.interest_growth_yoy_rel_pct : null,
    evidenceId: 'mk01_rel',
    period: (c) => (c.interest.state === 'ok' ? `${c.interest.body.data.latest_from}~${c.interest.body.data.latest_to}` : null),
    cell: (c) => {
      if (!c || c.interest.state !== 'ok') return c?.interest.state === 'error' ? dash('불러오지 못했어요') : wait;
      const d = c.interest.body.data;
      return d.rel_status === 'na' || d.interest_growth_yoy_rel_pct === null ? dash(d.rel_na_reason) : { text: signedPct(d.interest_growth_yoy_rel_pct) };
    },
  },
  // No per-item surge API yet (same as 상품 인텔리전스): '-' with the reason under the table.
  // 12/31: 표 아래 설명 줄 대신 칸에 '준비 중'.
  { label: '급상승 관심 (2주)', cell: () => ({ text: '준비 중' }) },
  {
    label: '가격 변동성',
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

// 12/31: 레이더 축 → 원래 값 막대 (가격 안정성 축의 원래 값은 가격 변동성)
const AXIS_METRIC: Record<RadarAxisId, CompareMetric> = { bs01: 'growth_pct', bs02: 'cv_pct', mk01_rel: 'interest_growth_yoy_rel_pct' };

export function ComparePage() {
  const [axis, setAxis] = useState<RadarAxisId>('bs01');
  const items = useApi<ItemsBody>('/items');
  const [ids, setIdsRaw] = useState<string[]>(() => loadCandidates());
  const [nextPick, setNextPick] = useState('');
  // 다른 화면에서 담아 온 후보를 이어 쓰게 이 브라우저에 남겨요 (캔버스 시안).
  const setIds = (fn: string[] | ((cur: string[]) => string[])) =>
    setIdsRaw((cur) => {
      const next = typeof fn === 'function' ? fn(cur) : fn;
      saveCandidates(next);
      return next;
    });
  const data = useCandidates(ids);
  const ask = useAsk();
  const { start: startReport, err: reportErr } = useStartReport();
  // 질문으로 후보가 바뀌면(같은 화면이라 주소는 그대로) 다시 읽어요.
  useEffect(() => {
    const on = () => setIdsRaw(loadCandidates());
    window.addEventListener(CMP_EVT, on);
    return () => window.removeEventListener(CMP_EVT, on);
  }, []);
  // 질문의 관점 → 칠할 행 (#202 §3 표). 가격·공급사는 칠할 행이 없어요(미정).
  // 가격 질문은 칠할 줄 없이 월별 가격 지수·레이더 가격 안정성으로 안내해요 (12/31, 가격 변동성 줄은 레이더로 옮김).
  const FOCUS_ROW: Partial<Record<Focus, string>> = { growth: '거래 성장률 (12개월)', interest: '지속 관심 (3개월)', season: '출하 시기' };
  const focusRow = ask.focus ? FOCUS_ROW[ask.focus] : undefined;
  const list = items.state === 'ok' ? items.body.data : [];
  const byId = new Map(list.map((i) => [i.item_id, i]));
  const name = (id: string) => byId.get(id)?.item_name_ko ?? id;

  const add = (id: string) => setIds((cur) => (cur.includes(id) || cur.length >= MAX_CANDIDATES ? cur : [...cur, id]));
  const remove = (id: string) =>
    setIds((cur) => {
      const left = cur.filter((x) => x !== id);
      // 하나만 남으면 바로 넘어가지 않고 인텔리전스로 볼지 물어요 (#202 §3).
      if (left.length === 1) setAsk({ askOne: true, askQ: ask.askQ, focus: ask.focus });
      return left;
    });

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
  // 캔버스 시안 Compare: 거래량 줄은 빼고, 가격 변동성은 표에서 빼고 레이더로 (강사님 피드백).
  const DROP = new Set(['최근 12개월 거래량', '가격 변동성']);
  const rows = (shown && !shown.grade && !shown.score ? ROWS.filter((r) => r.label !== GRADE_ROW) : ROWS).filter((r) => !DROP.has(r.label));
  const notComparable = rows.filter((r) => !rowComparable(r, cands));
  // 1/2 혜인: 항목별 1위 — 행마다 가장 높은 칸에 '1위', 비교표 위에 한 줄. 품목 전체 순위·추천은 하지 않아요(V4 (b), #190 Model E 뒤).
  const { tops, leadLine } = compareLead(rows, ids, data, name);
  const warns = [
    ...ids.flatMap((id) => naNotes(name(id), data[id])),
    ...notComparable.map((r) => `${r.label}: 후보끼리 기간이 달라 이 행은 비교할 수 없어요`),
    ...ids.flatMap((id) => {
      const n = missingPriceMonths(data[id]);
      return n ? [`${name(id)} 월별 가격 지수: 조사 가격이 없는 달이 ${n}개 있어요`] : [];
    }),
  ];
  // 12/31 혜인: '+ 후보 추가'도 열린 품목만 (상품 인텔리전스와 같은 규칙).
  const { isOpen, brief: briefIds, recent: recentIds } = useOpenItems();
  // 1/2 혜인(품목 선택 강조 시안): 2개를 고르기 전에는 빈 칸 4개와 품목 고르기 카드. 칩을 다시 누르면 빠져요.
  const few = ids.length < 2;
  // 1/2 혜인: 2개 이상 고르면 상품 인텔리전스처럼 제목 안에서 바꿔요 — '[미나리 ⌄] [참외 ⌄] [+] 후보 비교'.
  // 품목 이름을 누르면 다른 품목으로 바꾸거나 뺄 수 있고, +로 더 담아요(최대 4개). 색 점은 넣지 않아요(1/2 혜인).
  const REMOVE = '__remove';
  const swap = (from: string, to: string) => (to === REMOVE ? remove(from) : setIds((cur) => cur.map((x) => (x === from ? to : x))));
  const freeOpts = (cur: string | null) =>
    (['Fruit', 'Vegetable'] as const).map((grp) => (
      <optgroup key={grp} label={grp === 'Fruit' ? '과일' : '채소'}>
        {list
          .filter((i) => i.item_group === grp && (i.item_id === cur || (!ids.includes(i.item_id) && isOpen(i.item_id))))
          .map((i) => (
            <option key={i.item_id} value={i.item_id}>
              {i.item_name_ko}
            </option>
          ))}
      </optgroup>
    ));
  const candTitle = (
    <span className="ts-title cmp-title">
      {ids.map((id) => (
        <span key={id} className="ts-title__pick">
          <span className="ts-title__name" aria-hidden="true">
            {name(id)}
          </span>
          <label className="item-picker">
            <span className="item-picker__label">{name(id)} 바꾸기</span>
            <select className="item-picker__select" value={id} onChange={(e) => swap(id, e.target.value)}>
              {freeOpts(id)}
              <option value={REMOVE}>이 후보 빼기</option>
            </select>
          </label>
        </span>
      ))}
      {ids.length < MAX_CANDIDATES && (
        <span className="ts-title__pick cmp-title__add">
          <span className="cmp-title__plus" aria-hidden="true">+ 추가</span>
          <label className="item-picker">
            <span className="item-picker__label">후보 추가</span>
            <select className="item-picker__select" value="" onChange={(e) => e.target.value && add(e.target.value)}>
              <option value="" disabled>
                후보 추가
              </option>
              {freeOpts(null)}
            </select>
          </label>
        </span>
      )}
      <span>후보 비교</span>
    </span>
  );
  const free = list.filter((i) => !ids.includes(i.item_id) && isOpen(i.item_id));

  return (
    <>
      <PageHead
        icon="balance_scale.png"
        title={few || items.state !== 'ok' ? '후보 비교' : candTitle}
        description={null}
        aside={!few && items.state === 'ok' ? <PdfButton /> : undefined}
      />

      {/* 1/2 혜인: 항목별 1위 한 줄은 비교표 구역 안이 아니라 화면 맨 처음에, AI가 말하는 모양(✦ 아이콘만, 이름은 빼요 — 1/2 혜인)으로. */}
      {!few && leadLine && <AiLead>{leadLine}</AiLead>}

      {few && items.state === 'ok' && (
        <>
          <div className="ipc-slots">
            {Array.from({ length: MAX_CANDIDATES }, (_, i) => {
              const id = ids[i];
              return id ? (
                <div key={i} className="ipc-slot is-on">
                  <small>{i + 1}번</small>
                  <b>{name(id)}</b>
                  <button type="button" className="cmp-chip__x" onClick={() => remove(id)} aria-label={`${name(id)} 빼기`}>
                    ×
                  </button>
                </div>
              ) : (
                <div key={i} className="ipc-slot">
                  <small>
                    {i + 1}번 · {i < 2 ? '필수' : '선택'}
                  </small>
                  <b>+ 품목 담기</b>
                </div>
              );
            })}
          </div>
          <p className="ipc-left">{2 - ids.length}개만 더 고르면 비교표가 나와요.</p>
          <ItemPickCard
            items={list}
            heading="비교할 품목을 2~4개 골라요"
            sub="누를 때마다 위 칸에 차례로 담겨요. 다시 누르면 빠져요."
            picked={ids}
            isOpen={isOpen}
            brief={briefIds}
            recent={recentIds}
            askExample="미나리·참외 비교해 줘"
            onPick={(id) => (ids.includes(id) ? remove(id) : add(id))}
          />
        </>
      )}

      {items.state !== 'ok' && <div className="cmp-pickbar">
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
      </div>}

      {items.state === 'error' ? <p className="load-error">품목 목록을 불러오지 못했어요. ({items.message})</p> : null}

      {ids.length > 1 && (
        <AskAnswer>
          <p>
            {ask.focus === 'price'
              ? '가격은 품목마다 거래 단위(kg·개·단)가 달라 값을 그대로 나란히 두지 않아요. 평년 대비 가격 수준은 아래 월별 가격 지수에서, 가격이 얼마나 출렁이는지는 소싱 지표 레이더의 가격 안정성에서 같은 기준으로 비교해요.'
              : ask.focus
                ? focusRow
                  ? `질문에 맞춰 비교표의 ${josa(FOCUS_NAMES[ask.focus], '을', '를')} 볼 수 있는 줄을 칠했어요.`
                  : `${josa(FOCUS_NAMES[ask.focus], '은', '는')} 비교표에 칠할 줄이 없어요. 품목 이름을 눌러 상품 인텔리전스에서 봐 주세요.`
                : `${josa(ids.map(name).join('·'), '을', '를')} 같은 기간·같은 단위로 나란히 놓았어요.`}
          </p>
          {ask.focus === 'price' && (
            <button
              type="button"
              className="as-link ask-answer__more"
              onClick={() => document.getElementById('cmp-heat')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              월별 가격 지수로 가기 ↓
            </button>
          )}
          {focusRow && (
            <button
              type="button"
              className="as-link ask-answer__more"
              onClick={() => document.getElementById('cmp-focus-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            >
              비교표 {focusRow.replace(/\s*\(.*\)$/, '')} 줄로 가기 ↓
            </button>
          )}
        </AskAnswer>
      )}

      {ids.length < 2 ? (
        <>
          {items.state !== 'ok' && <Pending>비교할 품목을 2개 이상 골라 주세요. 최대 {MAX_CANDIDATES}개까지 나란히 볼 수 있어요.</Pending>}
          {ids.length === 1 && ask.askOne && (
            <div className="ask-answer">
              <span className="ask-answer__q">후보가 하나 남았어요</span>
              <p>
                {name(ids[0] ?? '')} 하나만 남았어요. {name(ids[0] ?? '')} 상품 인텔리전스로 볼까요?
              </p>
              <div className="next-action__btns">
                <a className="btn primary" href={toHash('intel', ids[0])} onClick={() => setAsk({})}>
                  {name(ids[0] ?? '')} 상품 인텔리전스로 보기
                </a>
                <button type="button" className="btn" onClick={() => setAsk({ askOne: false }, false)}>
                  여기서 후보 더 담기
                </button>
              </div>
              <span className="small muted">아래 질문칸에 '응'이라고 답해도 돼요.</span>
            </div>
          )}
        </>
      ) : (
        <>
          {warns.length ? (
            <div className="caution-list">
              {warns.map((w) => (
                <p key={w} className="caution">
                  <NoteIcon kind="warn" />
                  <span>{w}</span>
                </p>
              ))}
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
                        <a href={toHash('intel', id)} onClick={() => setAsk({ back: true, askQ: ask.askQ, focus: ask.focus })}>
                          {name(id)}
                        </a>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const ok = rowComparable(r, cands);
                    return (
                      <tr
                        key={r.label}
                        id={r.label === focusRow ? 'cmp-focus-row' : undefined}
                        className={[ok ? '' : 'cmp-row--na', r.label === focusRow ? 'ask-focus-row' : ''].filter(Boolean).join(' ') || undefined}
                      >
                        <th scope="row">
                          {r.label}
                          <MemoPin label={r.label} className="block-memo--inline" />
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
                              {tops.get(r.label)?.includes(id) && <span className="cmp-top">1위</span>}
                              {cell.note ? <div className="cmp-note">{cell.note}</div> : null}
                              {r.evidenceId ? <EvidenceMark c={c} indicatorId={r.evidenceId} /> : null}
                              {!ok && c && r.period ? <div className="cmp-note">{r.period(c)}</div> : null}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                  <tr className="cmp-row--next">
                    <th scope="row">다음</th>
                    {ids.map((id, i) => (
                      <td key={id} className="cmp-col" style={colStyle(i)}>
                        <a className="cmp-go" href={toHash('review', id, 'target')} aria-label={`${name(id)} 도입 검토`}>
                          도입 검토
                        </a>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </Section>

          <Section id="cmp-heat" title="월별 가격 지수" icon="bar_chart.png">
            <div className="pin-host">
            <MemoPin label="월별 가격 지수" />
            <p className="small muted">{HEATMAP_NOTE}</p>
            {failed('index') ? (
              <p className="load-error">월별 가격 지수를 불러오지 못했어요. ({failed('index')})</p>
            ) : !heat ? <p className="muted small">불러오는 중…</p> : heat.ok ? <PriceIndexHeatmap {...heat.props} /> : <p className="load-error">히트맵을 그리지 못했어요. ({heat.message})</p>}
            </div>
          </Section>

          <Section id="cmp-radar" title={radarTitle(shown)} icon="gem_stone.png">
            {failed('grade') ? (
              <p className="load-error">불러오지 못했어요. ({failed('grade')})</p>
            ) : !radar ? (
              <p className="muted small">불러오는 중…</p>
            ) : radar.ok ? (
              <>
                {/* 숨긴 등급의 이유 한 줄 (DESIGN §2.5, fe #94 리뷰 민지 1번). 레이더 아래 출처 줄에서는 빼서 한 번만. */}
                {shown && !shown.grade && shown.reason && <p className="small muted grade__why">{shown.reason}</p>}
                {/* 12/31 혜인: 레이더 옆 안내 두 줄은 ⓘ로 (상품 인텔리전스와 같게). '점수나 순위가 아니에요'는 늘 보여요(민지 4번). */}
                <InfoTitle
                  as="p"
                  className="grade__cohort small muted"
                  title={`${radar.props.cohortSize === null ? '비교한 품목 기준' : `비교한 품목 ${radar.props.cohortSize}개 기준`} · 점수나 순위가 아니에요`}
                  label="백분위 설명 보기"
                  info={<RadarGuideInfo n={radar.props.cohortSize} />}
                />
                <div className="pin-host">
                <MemoPin label="레이더" />
                <GradeRadar
                  {...radar.props}
                  noGuide
                  selectedAxis={axis}
                  onAxis={setAxis}
                  below={
                    <div className="axis-tabs" role="tablist" aria-label="지표 막대 고르기">
                      {RADAR_AXES.map((a) => (
                        <button
                          key={a}
                          type="button"
                          role="tab"
                          aria-selected={axis === a}
                          aria-controls="cmp-axis-bar"
                          className={`axis-tab${axis === a ? ' is-on' : ''}`}
                          onClick={() => setAxis(a)}
                        >
                          {RADAR_AXIS_LABEL[a]}
                        </button>
                      ))}
                    </div>
                  }
                />
                </div>

                {/* 12/31 혜인: 레이더 축 이름이나 아래 탭을 누르면 그 지표의 원래 값 막대 하나 (예전 '지표 비교' 섹션을 합침) */}
                {(() => {
                  const b = bars.find((x) => x.metric === AXIS_METRIC[axis]);
                  if (!b) return null;
                  return (
                    <div id="cmp-axis-bar" role="tabpanel" className="chart-block axis-bar">
                      <MemoPin label={b.title} />
                      <h3 className="chart-block__title">
                        {b.title}
                        {axis === 'bs02' && <span className="small muted"> · 낮을수록 가격 안정성이 높아요</span>}
                      </h3>
                      {failed(b.key, 'evidence') ? (
                        <p className="load-error">불러오지 못했어요. ({failed(b.key, 'evidence')})</p>
                      ) : !b.built ? (
                        <p className="muted small">불러오는 중…</p>
                      ) : b.built.ok ? (
                        <CompareBar key={b.metric} {...b.built.props} />
                      ) : (
                        <p className="load-error">그리지 못했어요. ({b.built.message})</p>
                      )}
                    </div>
                  );
                })()}
              </>
            ) : (
              <p className="load-error">레이더를 그리지 못했어요. ({radar.message})</p>
            )}
          </Section>

          <Section id="cmp-history" title="리서치 이력 비교" icon="flashlight.png">
            <ItemReports ids={ids} />
          </Section>

          <NextSplit
            report={{
              icon: 'page_facing_up.png',
              title: '리포트로 정리',
              when: '팀장·회의에 공유할 때, 고른 품목을 나란히 본 내용을 보고용 글로 정리해요.',
              children: (
                <ReportFocus
                  screen={`후보 비교 · ${ids.map(name).join('·')}`}
                  basketKey={`screen:compare:${ids.join(',')}`}
                  sections={['비교표', '월별 가격 지수', radarTitle(shown)]}
                  defaultOn={[]}
                  head={`${ids.map(name).join('·')} 후보 비교에서 본 내용을 리포트로 정리해 줘.`}
                  makeLabel="이 비교로 리포트 만들기 →"
                  startReport={startReport}
                  reportErr={reportErr}
                />
              ),
            }}
            pdf={<PdfBlock what={`${ids.map(name).join('·')} 비교 화면을 그대로 파일로 남겨요. 회의 자료에 붙이거나 메일로 보낼 때 써요.`} />}
            review={{
              icon: 'abacus.png',
              title: '도입 검토',
              when: '공급사를 찾고 원가를 맞춰 볼 때, 하나를 골라 넘어가요. 여러 개면 하나씩 따로 검토해요.',
              children: (
                <>
                  <select value={nextPick || ids[0]} onChange={(e) => setNextPick(e.target.value)} aria-label="도입 검토할 품목">
                    {ids.map((id) => (
                      <option key={id} value={id}>
                        {name(id)}
                      </option>
                    ))}
                  </select>
                  <a className="btn primary btn-strong" href={toHash('review', nextPick || ids[0], 'target')}>
                    도입 검토
                  </a>
                </>
              ),
            }}
          />
        </>
      )}
      <ToPanel slot="ask">
        <AskNext view="compare" cur={ids} />
      </ToPanel>
    </>
  );
}
