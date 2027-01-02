// 리포트 본문과 초안 (AI02, DESIGN §14.6). Shape: 김한승 fe #64 (2026-12-22 07:02, corrected 07:04), implemented in be #35
// (API_SPEC 0.7 §3.4).
// - 초안 (`mode: "draft"`, `result.outline`): 10 numbered sections with what each will cover (`plan`) and the main facts
//   (`points`), then `리포트 생성하기`.
// - 리포트 (`mode: "report"`, `result.report`): the same 10 sections. AI sections are paragraphs, each with its [n] marks;
//   `grade` (소싱 등급 설명) comes from GET /items/{id}/grade and `evidence` (근거 자료·출처) from `result.evidence`, never
//   from AI text (the AI has no grade tool and must not state grades). 마케팅 분석 carries the season bands.
// Text and values are shown as returned; nothing here computes an analytical result (CLAUDE.md).
import { setCandidates } from '../compare/pending';
import { Fragment, useId, useMemo, type ReactNode } from 'react';
import { toHash } from '../../app/router';
import type { ItemsResponse } from '../../components/charts';
import { useApiMany, type Loaded } from '../../hooks/useApi';
import type { GradeBody, GradeComponent } from '../../services/api/gradeTypes';
import type {
  EvidenceEntry,
  OutlineSection,
  ReportSection,
  ReportSectionKey,
  ResearchData,
} from '../../services/api/researchTypes';
import { dataYear, isoWeekText } from '../../components/charts/adapters';
import { GRADE_HIDDEN, GRADE_MEANING, GradeBadge, INPUT_NAME, gradeView, pctText, valueText } from '../intel/GradeSection';
import { EvidenceTable, NOT_ADVICE, NOT_VALIDATED, Refs, evidenceNumbers, type EvidenceStatusCell } from '../research/ResearchView';
import { REPORT_ORDER, REPORT_ORDER_MULTI, orderSections, periodText, reportItemIds } from './reportLogic';
import { ReportBands } from './ReportBands';
import { ReportLead, ReportRadar, ReportSeason, ReportTrend } from './ReportCharts';
import { ReportNumbers } from './ReportNumbers';
import { parseMemoEntry, questionParts } from '../memo/memoLogic';
import { AttachBox, AttachedReviews, latestRecords, useAttach } from './ReviewAttach';
import '../memo/memo.css';

interface IntroProps {
  question: string | null;
  understood: string;
  period: { from: string; to: string } | null;
  /** 메모 반영 records: the memos this draft or report reflects (`data.notes`). */
  notes?: string[];
  /** `초안` or `리포트`, for a memo on the whole document. */
  kind?: string;
}

/**
 * 맨 위 크림 상자: 질문, 이렇게 이해했어요, 반영한 수정 메모, 관찰 기간 (DESIGN §14.6 v0.7; prototype-v2 q-table: each memo
 * is its quote chip, or `리포트 전체`, then → the note).
 */
export function ReportIntro({ question, understood, period, notes = [], kind = '리포트' }: IntroProps) {
  return (
    <dl className="rp-intro" data-testid="report-intro">
      {/* 12/31 혜인: 인텔·후보 비교에서 만든 질문은 첫 문장 / 꼭 넣을 것 / 넣은 메모로 나눠 보여요 */}
      {question &&
        (() => {
          const qp = questionParts(question);
          return (
            <>
              <div>
                <dt>질문</dt>
                <dd>{qp.head}</dd>
              </div>
              {qp.focus.length > 0 && (
                <div>
                  <dt>꼭 넣을 것</dt>
                  <dd className="rp-focus">
                    {qp.focus.map((x) => (
                      <span key={x} className="rf-chip on">
                        ✓ {x}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
              {qp.memos.length > 0 && (
                <div>
                  <dt>넣은 메모</dt>
                  <dd>
                    <MemoList entries={qp.memos} kind={kind} />
                  </dd>
                </div>
              )}
            </>
          );
        })()}
      <div>
        <dt>이렇게 이해했어요</dt>
        <dd>
          <b>{understood || '-'}</b>
        </dd>
      </div>
      {notes.length > 0 && (
        <div>
          <dt>반영한 수정 메모</dt>
          <dd>
            <MemoList entries={notes} kind={kind} testId="memo-applied" />
          </dd>
        </div>
      )}
      <div>
        <dt>관찰 기간</dt>
        <dd>{periodText(period)}</dd>
      </div>
    </dl>
  );
}

/** 메모 줄: [자리] “인용” → 메모. 반영한 수정 메모·넣은 메모 같은 모양. */
function MemoList({ entries, kind, testId }: { entries: string[]; kind: string; testId?: string }) {
  return (
    <ul className="memo-applied" data-testid={testId}>
      {entries.map((n, i) => {
        const m = parseMemoEntry(n);
        return (
          <li key={i}>
            {m.where && <span className="small muted">{m.where} · </span>}
            <span className={m.quote ? 'mq' : 'mq mq-all'}>{m.quote ? `“${m.quote}”` : m.where ? '구역 전체' : `${kind} 전체`}</span> → {m.note}
          </li>
        );
      })}
    </ul>
  );
}

function SectionTitle({ no, title }: { no: number; title: string }) {
  return (
    <h2 className="rp-sec__title">
      <span className="rp-sec__no">{no}</span>
      {title}
    </h2>
  );
}

/** What 리포트 생성하기 adds to a section, under its title in the draft (prototype-v2 `ol-adds`). */
const DRAFT_ADDS: Partial<Record<ReportSectionKey, string>> = {
  comparison: '분류별 품목 수, [후보 비교에서 열기]',
  items: '품목별 [상품 인텔리전스] 링크',
  marketing: '12개월 시즌 띠(출하 월·관심이 오르기 시작하는 달)',
  grade: '품목별 소싱 등급 API 값 (보이는 범위는 위 계획 줄과 같아요)', // be writes the plan per SG01 display
  evidence: '근거 자료·출처 표와 자료 충실도',
};

export const DRAFT_INTRO =
  '리포트에 들어갈 내용과 핵심 수치예요. 괜찮으면 [리포트 생성하기]로 문장·그래프·출처를 채워요.';

interface OutlineProps {
  data: ResearchData;
  onGenerate: () => void;
  generating: boolean;
  /** Error from the 리포트 생성하기 request. */
  generateError: string | null;
}

/** 초안 = 구성안: the 10 sections and their key points, then 리포트 생성하기. */
// 12/31 혜인: 리포트 생성이 잠긴 이유와 다음에 할 일 (답을 찾은 초안에서만 생성 — 이유를 말해요).
const NEXT = "품목 이름을 넣어 질문을 바꿔 다시 물어보거나, 오른쪽 AI 패널에 고칠 점을 적어 다시 만들어 보세요.";
export function lockedText(outcome: string | null | undefined): string {
  switch (outcome) {
    case 'insufficient_evidence':
      return `이 질문에 답할 자료가 부족하다고 나와서 리포트로 만들 수 없어요. ${NEXT} 메모로 없는 자료(예: 주별 원자료)를 요구했다면 그 메모를 빼 보세요.`;
    case 'no_match':
      return `질문에 맞는 품목을 찾지 못해서 리포트로 만들 수 없어요. 품목 이름을 넣어 다시 물어보세요.`;
    case 'out_of_scope':
      return `판매량 예측·발주량처럼 이 서비스가 하지 않는 일이라 리포트로 만들 수 없어요. 판매량 가정은 도입 검토에서 직접 넣어 계산해 볼 수 있어요.`;
    case 'unsupported':
      return `지원하지 않는 질문(16개 품목 밖, 문서 근거가 필요한 질문 등)이라 리포트로 만들 수 없어요. ${NEXT}`;
    default:
      return `답을 찾은 초안에서만 리포트를 만들 수 있어요. ${NEXT}`;
  }
}

/**
 * 1/2 혜인: 초안 단계는 없앴어요. 답을 못 찾은 초안(자료 부족 등)은 초안 구성을 보여 주지 않고,
 * 리포트를 만들지 못한 이유와 다시 물어보는 방법만 보여요.
 */
export function NoReportView({ data }: { data: ResearchData }) {
  const r = data.result;
  return (
    <article className="rp-doc" data-testid="report-none">
      <ReportIntro question={data.question} understood={r?.outline?.understood ?? ''} period={r?.outline?.period ?? null} notes={data.notes} kind="리포트" />
      <div className="rs-note" role="status">
        <b>리포트를 만들지 못했어요.</b> {lockedText(r?.outcome)}
      </div>
    </article>
  );
}

export function OutlineView({ data, onGenerate, generating, generateError }: OutlineProps) {
  const r = data.result;
  const outline = r?.outline;
  if (!r || !outline) return <p className="rs-msg">초안 내용이 없어요.</p>;
  const canGenerate = data.state === 'completed' && r.outcome === 'answered';
  return (
    <article className="rp-outline" data-testid="report-outline">
      <ReportIntro question={data.question} understood={outline.understood} period={outline.period} notes={data.notes} kind="초안" />
      <div className="rp-outline__head">
        <b>리포트 초안</b>
        <span className="small muted">{DRAFT_INTRO}</span>
      </div>
      {orderSections(outline.sections).map((sec, i) => (
        <OutlineSectionView key={sec.key} no={i + 1} sec={sec} />
      ))}
      <div className="rp-generate">
        <button type="button" className="btn primary" onClick={onGenerate} disabled={!canGenerate || generating} data-testid="report-generate">
          {generating ? '리포트를 만드는 중…' : '리포트 생성하기'}
        </button>
        {!canGenerate && data.state === 'completed' && <span className="small muted rp-generate__why">{lockedText(r.outcome)}</span>}
        {generateError && (
          <span className="load-error" role="alert">
            {generateError}
          </span>
        )}
      </div>
    </article>
  );
}

function OutlineSectionView({ no, sec }: { no: number; sec: OutlineSection }) {
  const adds = DRAFT_ADDS[sec.key];
  const points = sec.points.filter(Boolean);
  return (
    <section className="rp-sec" data-section={sec.key} data-source={sec.source}>
      <SectionTitle no={no} title={sec.title} />
      {sec.plan && <p className="rp-plan">{sec.plan}</p>}
      {points.length ? (
        <ul className="rp-points">
          {points.map((p, j) => (
            <li key={j}>{p}</li>
          ))}
        </ul>
      ) : sec.source === 'ai' ? (
        <p className="small muted">해당 없음</p>
      ) : null}
      {adds && <p className="rp-adds small">생성하면 + {adds}</p>}
    </section>
  );
}

interface ReportDocProps {
  data: ResearchData;
  items: Loaded<ItemsResponse>;
  status: (e: EvidenceEntry) => EvidenceStatusCell | null;
  /** Under the evidence table (`자료 충실도는 지금 데이터 기준이에요.`). */
  evidenceFooter: ReactNode;
  /** "Data refreshed since the report" line, under the season band caption (DESIGN §14.6). */
  refreshedLine: ReactNode;
}

/** 리포트: the 10 numbered sections. */
export function ReportDoc({ data, items, status, evidenceFooter, refreshedLine }: ReportDocProps) {
  const scope = useId();
  // 1/2 혜인: 붙인 검토 기록은 결론 구역 안이 아니라 결론 다음 따로 된 칸(MD 도입 검토)에 보여요.
  const att = useAttach(data.research_id);
  const r = data.result;
  const report = r?.report;
  if (!r || !report) return <p className="rs-msg">리포트 내용이 없어요.</p>;
  const no = evidenceNumbers(r.evidence);
  const it = items.state === 'ok' ? items.body.data : [];
  const name = (id: string) => it.find((x) => x.item_id === id)?.item_name_ko ?? id;
  // The refreshed line sits under the season bands; with no bands it goes under the evidence table.
  const hasBands = report.sections.some((sec) => sec.key === 'marketing') && (report.sections.some((sec) => sec.key === 'marketing' && sec.item_ids.length > 0) || reportItemIds(data).length > 0);
  // 1/2 혜인: 결론부터(REPORT_ORDER), 쓴 내용이 없는 구역은 숨겨요(번호도 다시 매겨요). 품목 하나면 후보 비교 요약도 숨겨요.
  const reportItems = reportItemIds(data);
  // 1/2: AI 문장이 검증에서 빠져도(고정 문장) 그래프가 있는 구역은 남겨요. 구역의 item_ids가 비면 리포트 품목을 써요.
  const secItems = (sec: ReportSection) => (sec.item_ids.length ? sec.item_ids : reportItems);
  const has = (sec: ReportSection): boolean => {
    if (sec.key === 'comparison') return secItems(sec).length > 1;
    if (sec.key === 'business') return sec.paragraphs.length > 0 || reportItems.length > 0;
    if (sec.key === 'risks') return r.limitations.length > 0 || sec.paragraphs.length > 0;
    if (sec.key === 'marketing') return sec.paragraphs.length > 0 || secItems(sec).length > 0;
    if (sec.key === 'conclusion') return sec.paragraphs.length > 0 || sec.item_ids.length > 0 || data.item_ids.length > 0;
    if (sec.key === 'items') return sec.paragraphs.length > 0;
    if (sec.source === 'grade_api') return sec.item_ids.length > 0;
    if (sec.source === 'evidence') return r.evidence.length > 0;
    return sec.paragraphs.length > 0;
  };
  // 1/2 혜인: 품목이 여럿이면(후보 비교에서 온 리포트) 후보 비교 화면 순서로, 핵심 숫자 표는 '후보 비교' 안으로 합쳐요.
  const multi = reportItems.length > 1;
  const shown = orderSections(report.sections, multi ? REPORT_ORDER_MULTI : REPORT_ORDER).filter(has);
  const numbersInCompare = multi && shown.some((x) => x.key === 'comparison');
  // 핵심 숫자 표는 요약 바로 뒤(요약이 없으면 결론 뒤)에 와요.
  const numbersAt =
    reportItems.length && !numbersInCompare ? Math.max(shown.findIndex((x) => x.key === 'summary'), shown.findIndex((x) => x.key === 'conclusion')) : -1;
  return (
    <article className="rp-doc" data-testid="report-doc">
      <ReportIntro question={data.question} understood={report.understood} period={report.period} notes={data.notes} kind="리포트" />
      {!r.validated ? (
        <p className="rs-note">
          {NOT_VALIDATED}
          {r.fallback_reason ? ` (${r.fallback_reason})` : ''}
        </p>
      ) : null}
      {multi && <ReportLead itemIds={reportItems} name={name} />}
      {shown.map((sec, i) => (
        <Fragment key={sec.key}>
        <section className="rp-sec" data-section={sec.key} data-source={sec.source}>
          <SectionTitle no={i + 1 + (numbersAt >= 0 && i > numbersAt ? 1 : 0)} title={sec.title} />
          {/* `limitations` first, the AI paragraphs under them ([Proposed] fe #64 question 2). 12/31: 제목이 '리스크·한계'라 경고 아이콘 없이 점 목록. */}
          {sec.key === 'risks' && r.limitations.length > 0 && (
            <ul className="risk-list">
              {r.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}
          {sec.source === 'ai' && <Paragraphs sec={sec} no={no} scope={scope} year={dataYear(data)} />}
          {sec.key === 'summary' && <p className="small muted">{NOT_ADVICE}</p>}
          {sec.key === 'comparison' && <ComparisonLine itemIds={secItems(sec)} items={items} />}
          {sec.key === 'comparison' && numbersInCompare && <ReportNumbers itemIds={reportItems} items={items} />}
          {sec.key === 'business' && <ReportTrend itemIds={reportItems} items={items} name={name} />}
          {sec.key === 'items' && <ItemLinks itemIds={sec.item_ids} name={name} />}
          {sec.key === 'marketing' && multi && <ReportBands itemIds={secItems(sec)} items={items} asOfLine={refreshedLine} heading={false} />}
          {sec.key === 'marketing' && !multi && <ReportSeason itemIds={secItems(sec)} items={items} name={name} asOfLine={refreshedLine} />}
          {sec.source === 'grade_api' && <ReportRadar itemIds={sec.item_ids} />}
          {sec.source === 'grade_api' && <GradeRows itemIds={sec.item_ids} name={name} />}
          {sec.key === 'conclusion' && <NextPerItem att={att} itemIds={sec.item_ids.length ? sec.item_ids : data.item_ids} name={name} />}
          {sec.source === 'evidence' && (
            <EvidenceTable
              evidence={r.evidence}
              scope={scope}
              status={status}
              footer={
                <>
                  {evidenceFooter}
                  {!hasBands && refreshedLine}
                </>
              }
              heading={false}
            />
          )}
        </section>
        {sec.key === 'conclusion' && (
          <AttachedReviews
            recs={(() => {
              const recs = latestRecords(sec.item_ids.length ? sec.item_ids : data.item_ids);
              return att.ids.map((id) => recs.get(id)).filter((x): x is NonNullable<typeof x> => !!x);
            })()}
            name={name}
            onRemove={att.remove}
          />
        )}
        {i === numbersAt && (
          <section className="rp-sec" data-section="numbers">
            <SectionTitle no={i + 2} title="핵심 숫자" />
            <ReportNumbers itemIds={reportItems} items={items} />
          </section>
        )}
        </Fragment>
      ))}
    </article>
  );
}

function Paragraphs({ sec, no, scope, year }: { sec: ReportSection; no: Map<string, number>; scope: string; year?: number }) {
  // 그래프가 붙는 구역(후보 비교·비즈니스·마케팅)은 문장이 없으면 그래프만 보여요.
  if (!sec.paragraphs.length) return ['risks', 'comparison', 'business', 'marketing'].includes(sec.key) ? null : <p className="small muted">이 구역에 쓴 내용이 없어요.</p>;
  return (
    <>
      {sec.paragraphs.map((p, j) => (
        <p key={j} className="rp-para">
          {isoWeekText(p.text, year)}
          <Refs ids={p.evidence_ids} no={no} scope={scope} />
        </p>
      ))}
    </>
  );
}

const GROUP_NAME = { Fruit: '과일', Vegetable: '채소' } as const;

/** 후보 비교 요약 머리 한 줄: 분류 이름·개수 and `후보 비교에서 열기 ›` (DESIGN §14.6 v0.7). */
function ComparisonLine({ itemIds, items }: { itemIds: string[]; items: Loaded<ItemsResponse> }) {
  if (!itemIds.length) return null;
  const list = items.state === 'ok' ? items.body.data : [];
  const counts = (['Fruit', 'Vegetable'] as const)
    .map((g) => [g, itemIds.filter((id) => list.find((x) => x.item_id === id)?.item_group === g).length] as const)
    .filter(([, n]) => n > 0);
  return (
    <p className="rp-line small">
      {counts.length ? counts.map(([g, n]) => `${GROUP_NAME[g]} ${n}개`).join(' · ') : `${itemIds.length}개 품목`}
      {' · '}
      <a href={toHash('compare')} onClick={() => setCandidates(itemIds)}>
        후보 비교에서 열기 ({Math.min(itemIds.length, 4)}개) ›
      </a>
    </p>
  );
}

function ItemLinks({ itemIds, name }: { itemIds: string[]; name: (id: string) => string }) {
  if (!itemIds.length) return null;
  return (
    <p className="rp-line small">
      {itemIds.map((id, j) => (
        <span key={id}>
          {j > 0 && ' · '}
          <a className="rs-item" href={toHash('intel', id)}>
            {name(id)}
          </a>
        </span>
      ))}
      <span className="muted"> — 상품 인텔리전스에서 자세히</span>
    </p>
  );
}

/**
 * 소싱 등급 설명: 광택 등급 배지 + 품목 + 뜻, one row per item, from GET /items/{id}/grade (DESIGN §14.6). Once the grade
 * is hidden (`cohort.display` not `full`, main #159 §6, be #37) each row is the item and its three input values with their
 * percentiles instead, and the backend's reason stays on top (it is also the grade API's meta.notes).
 */
const INPUTS_NOTE = '백분위는 비교한 품목 안에서 지표마다 따로 본 위치예요. 점수나 순위가 아니고, 구매 추천도 아니에요.'; // main #159 조건 문장, 리포트엔 레이더 옆 줄이 없어 그대로 둬요 (data #117 리뷰 12/31)

/** `거래 성장률 +12.0% (백분위 80.0) · …`: one item's input values with their percentiles, when the grade is hidden. */
export function inputsLine(components: GradeComponent[]): string {
  return components
    .map((c) => `${INPUT_NAME[c.input_id] ?? c.input_id} ${valueText(c)}${c.percentile === null ? '' : ` (백분위 ${pctText(c.percentile)})`}`)
    .join(' · ');
}

function GradeRows({ itemIds, name }: { itemIds: string[]; name: (id: string) => string }) {
  const paths = useMemo(() => itemIds.map((id) => `/items/${encodeURIComponent(id)}/grade`), [itemIds]);
  const grades = useApiMany<GradeBody>(paths);
  if (!itemIds.length) return <p className="small muted">이 섹션에 넣을 품목이 없어요.</p>;
  const notes = new Set<string>();
  const reasons = new Set<string>();
  let hidden = false;
  paths.forEach((p) => {
    const g = grades.get(p);
    if (g?.state === 'ok') {
      g.body.meta.notes?.forEach((n) => notes.add(n));
      if (!gradeView(g.body.data.cohort).grade) hidden = true;
      const why = g.body.data.cohort.display_reason;
      if (why) reasons.add(why);
    }
  });
  // 등급을 숨긴 이유는 서버 문장 그대로 한 번 (DESIGN §2.5, fe #94 리뷰 민지 1번). 서버 이유가 없을 때만 GRADE_HIDDEN.
  if (hidden && reasons.size === 0) notes.add(GRADE_HIDDEN);
  return (
    <div className="rp-grades" data-testid="report-grades">
      {[...notes].map((n) => (
        <span key={n} className="sim-label">
          {n}
        </span>
      ))}
      <ul>
        {itemIds.map((id, j) => {
          const g = grades.get(paths[j]!);
          if (!g || g.state === 'loading' || g.state === 'idle') {
            return (
              <li key={id}>
                <b>{name(id)}</b> <span className="small muted">등급을 불러오는 중…</span>
              </li>
            );
          }
          if (g.state === 'error') {
            return (
              <li key={id}>
                <b>{name(id)}</b>{' '}
                <span className="small muted">{g.status === 404 ? '소싱 등급 입력이 아직 없어요.' : '등급을 불러오지 못했어요.'}</span>
              </li>
            );
          }
          const d = g.body.data;
          if (!gradeView(d.cohort).grade) {
            return (
              <li key={id} data-display={d.cohort.display}>
                <a className="rs-item" href={toHash('intel', id)}>
                  {d.item_name_ko}
                </a>
                <span className="small">{d.status === 'na' ? (d.na_reason ?? '입력 지표가 모자라요.') : inputsLine(d.components)}</span>
              </li>
            );
          }
          const level = d.status === 'available' && d.grade ? d.grade : null;
          return (
            <li key={id} data-grade={level ?? 'NA'}>
              <GradeBadge grade={level} />
              <a className="rs-item" href={toHash('intel', id)}>
                {d.item_name_ko}
              </a>
              <span className="small">{level ? GRADE_MEANING[level] : (d.na_reason ?? '등급을 매길 근거가 부족해요.')}</span>
            </li>
          );
        })}
      </ul>
      <p className="small muted">{hidden ? INPUTS_NOTE : '등급은 데이터로 매긴 검토 순서이고, 구매 추천이 아니에요.'}</p>
    </div>
  );
}

/** 결론 아래 품목마다 다음 행동 (캔버스 시안 Report 10번): 리포트에 나온 순서 그대로, 어느 품목이 낫다고 표시하지 않아요. */
function NextPerItem({ att, itemIds, name }: { att: ReturnType<typeof useAttach>; itemIds: string[]; name: (id: string) => string }) {
  // 12/31 혜인: 저장된 도입 검토 기록이 있으면 [리포트에 붙이기] — 누를 때만 결론 다음 'MD 도입 검토' 칸에 들어가요(1/2).
  const recs = latestRecords(itemIds);
  if (!itemIds.length) return null;
  return (
    <div className="rp-next2">
      {itemIds.map((id) => (
        <AttachBox
          key={id}
          itemId={id}
          rec={recs.get(id)}
          name={name(id)}
          on={att.ids.includes(id)}
          onAdd={() => att.add(id)}
          onRemove={() => att.remove(id)}
        />
      ))}
    </div>
  );
}
