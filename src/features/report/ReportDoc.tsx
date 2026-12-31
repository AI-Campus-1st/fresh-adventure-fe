// 리포트 본문과 초안 (AI02, DESIGN §14.6). Shape: 김한승 fe #64 (2026-12-22 07:02, corrected 07:04), implemented in be #35
// (API_SPEC 0.7 §3.4).
// - 초안 (`mode: "draft"`, `result.outline`): 10 numbered sections with what each will cover (`plan`) and the main facts
//   (`points`), then `리포트 생성하기`.
// - 리포트 (`mode: "report"`, `result.report`): the same 10 sections. AI sections are paragraphs, each with its [n] marks;
//   `grade` (소싱 등급 설명) comes from GET /items/{id}/grade and `evidence` (근거 자료·출처) from `result.evidence`, never
//   from AI text (the AI has no grade tool and must not state grades). 마케팅 분석 carries the season bands.
// Text and values are shown as returned; nothing here computes an analytical result (CLAUDE.md).
import { setCandidates } from '../compare/pending';
import { useId, useMemo, type ReactNode } from 'react';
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
import { screeningLine, screenLabel } from '../intel/Screening';
import { EvidenceTable, NOT_ADVICE, NOT_VALIDATED, Refs, evidenceNumbers, type EvidenceStatusCell } from '../research/ResearchView';
import { ReportBands } from './ReportBands';
import { orderSections, periodText } from './reportLogic';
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
const NEXT = "아래 '이 초안에서 고칠 점'에 다른 방향을 적어 수정 초안을 만들거나, 질문을 바꿔 다시 물어보세요.";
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
  const r = data.result;
  const report = r?.report;
  if (!r || !report) return <p className="rs-msg">리포트 내용이 없어요.</p>;
  const no = evidenceNumbers(r.evidence);
  const it = items.state === 'ok' ? items.body.data : [];
  const name = (id: string) => it.find((x) => x.item_id === id)?.item_name_ko ?? id;
  // The refreshed line sits under the season bands; with no bands it goes under the evidence table.
  const hasBands = report.sections.some((sec) => sec.key === 'marketing' && sec.item_ids.length > 0);
  return (
    <article className="rp-doc" data-testid="report-doc">
      <ReportIntro question={data.question} understood={report.understood} period={report.period} notes={data.notes} kind="리포트" />
      {!r.validated ? (
        <p className="rs-note">
          {NOT_VALIDATED}
          {r.fallback_reason ? ` (${r.fallback_reason})` : ''}
        </p>
      ) : null}
      {orderSections(report.sections).map((sec, i) => (
        <section key={sec.key} className="rp-sec" data-section={sec.key} data-source={sec.source}>
          <SectionTitle no={i + 1} title={sec.title} />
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
          {sec.key === 'comparison' && <ComparisonLine itemIds={sec.item_ids} items={items} />}
          {sec.key === 'items' && <ItemLinks itemIds={sec.item_ids} name={name} />}
          {sec.key === 'marketing' && <ReportBands itemIds={sec.item_ids} items={items} asOfLine={refreshedLine} heading={false} />}
          {sec.source === 'grade_api' && <GradeRows itemIds={sec.item_ids} name={name} />}
          {sec.key === 'conclusion' && <NextPerItem researchId={data.research_id} itemIds={sec.item_ids.length ? sec.item_ids : data.item_ids} name={name} />}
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
      ))}
    </article>
  );
}

function Paragraphs({ sec, no, scope, year }: { sec: ReportSection; no: Map<string, number>; scope: string; year?: number }) {
  if (!sec.paragraphs.length) return sec.key === 'risks' ? null : <p className="small muted">이 구역에 쓴 내용이 없어요.</p>;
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
      if (screeningLine(g.body.data)) notes.add(screenLabel(g.body.data));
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
                {screeningLine(d) ? <span className="small">{screeningLine(d)}</span> : null}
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
function NextPerItem({ researchId, itemIds, name }: { researchId: string; itemIds: string[]; name: (id: string) => string }) {
  // 12/31 혜인: 저장된 도입 검토 기록이 있으면 [리포트에 붙이기] — 누를 때만 결론 아래에 기록 표가 붙어요.
  const recs = latestRecords(itemIds);
  const att = useAttach(researchId);
  if (!itemIds.length) return null;
  return (
    <>
      {/* 12/31 혜인: 품목마다 한 줄. 도입 검토 기록이 있으면 그 줄이 민트 네모 칸이 되고 기록 안내·붙이기가 함께 들어가요. */}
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
      <AttachedReviews
        recs={att.ids.map((id) => recs.get(id)).filter((r): r is NonNullable<typeof r> => !!r)}
        name={name}
        onRemove={att.remove}
      />
    </>
  );
}
