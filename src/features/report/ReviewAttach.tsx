// 12/31 혜인: 리포트 결론 구역에 도입 검토 기록 붙이기 (MD가 [리포트에 붙이기]를 누를 때만).
// AI가 쓴 글이 아니라 저장할 때의 서버 계산값을 그대로 보여 줘요(여기서 새로 계산하지 않음). AI에게 보내지도 않아요.
// 붙인 표시는 이 브라우저에만 남아요(팀원에게 보이려면 서버에 칸이 필요 — 동결 뒤). 기록은 지금 목업 localStorage, 나중엔 GET /v1/reviews?latest_only.
import { useState } from 'react';
import { toHash } from '../../app/router';
import { DECISION_LABEL, readAllRecords, type RecordVersion } from '../records/reviewRecords';
import { num, pct, unitWord, won, wonMan } from '../review/labels';
import '../records/records.css';
import '../review/review.css';
import { ComparedTable, comparedOf, quoteCountOf, recordLead } from '../records/RecordReport';

const key = (researchId: string) => `fa.report.attach.${researchId}`;
function loadAttach(researchId: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(key(researchId)) ?? '[]') as string[];
  } catch {
    return [];
  }
}
function saveAttach(researchId: string, ids: string[]) {
  try {
    if (ids.length) localStorage.setItem(key(researchId), JSON.stringify(ids));
    else localStorage.removeItem(key(researchId));
  } catch {
    /* storage blocked */
  }
}

/** 품목마다 가장 최근 기록. */
export function latestRecords(itemIds: string[]): Map<string, RecordVersion> {
  const out = new Map<string, RecordVersion>();
  for (const g of readAllRecords()) {
    const v = g.versions[0];
    if (v && itemIds.includes(g.itemId)) out.set(g.itemId, v);
  }
  return out;
}

export function useAttach(researchId: string) {
  const [ids, setIds] = useState<string[]>(() => loadAttach(researchId));
  const set = (next: string[]) => {
    saveAttach(researchId, next);
    setIds(next);
  };
  return {
    ids,
    add: (id: string) => set(ids.includes(id) ? ids : [...ids, id]),
    remove: (id: string) => set(ids.filter((x) => x !== id)),
  };
}

const day = (at: string) => at.slice(5, 10).replace('-', '/');

/** 결론 품목 한 줄: 이름 [근거 더 보기] … [도입 검토]. 기록이 있으면 민트 칸 + 기록 안내 + [리포트에 붙이기]. */
export function AttachBox({
  itemId,
  rec,
  name,
  on,
  onAdd,
  onRemove,
}: {
  itemId: string;
  rec: RecordVersion | undefined;
  name: string;
  on: boolean;
  onAdd: () => void;
  onRemove: () => void;
}) {
  return (
    <div className={`rp-item${rec ? ' has-rec' : ''}`}>
      <div className="rp-item__say">
        <strong>{name}</strong>
        {rec && (
          <span className="small muted">
            {day(rec.at)}에 도입 검토한 기록이 있어요 · {DECISION_LABEL[rec.decision]} · {rec.version}차{on ? ' · 결론 아래 MD 도입 검토에 붙였어요' : ''}
          </span>
        )}
      </div>
      <div className="rp-item__btns">
        <a className="btn" href={toHash('intel', itemId)}>
          근거 더 보기
        </a>
        {/* 12/31 혜인: 기록이 있으면 '다시 검토하기'는 흰 버튼, 이 줄의 주 버튼은 '검토 기록 붙이기' (습관적으로 새 검토를 누르지 않게) */}
        {rec ? (
          <>
            <a className="btn" href={toHash('review', itemId, 'target')}>
              다시 검토하기
            </a>
            {on ? (
              <button type="button" className="btn" onClick={onRemove}>
                검토 기록 빼기
              </button>
            ) : (
              <button type="button" className="btn primary" onClick={onAdd}>
                이 리포트에 검토 기록 붙이기
              </button>
            )}
          </>
        ) : (
          <a className="btn primary btn-strong" href={toHash('review', itemId, 'target')}>
            도입 검토
          </a>
        )}
      </div>
    </div>
  );
}

/**
 * 1/2 혜인: 결론 다음 따로 된 칸 'MD 도입 검토 (AI가 쓴 글 아님)'. MD가 [붙이기]를 누른 품목만.
 * 검토 기록 화면(상사 보고형)을 줄인 것: 결론 한 줄 · 공급사 비교표 · 수익성 숫자 4칸 · MD 의견 · [기록 전체 보기].
 * 값은 저장할 때의 서버 계산 그대로예요(새로 계산하지 않음). 그래프는 기록 화면에만 있어요.
 */
export function AttachedReviews({ recs, name, onRemove }: { recs: RecordVersion[]; name: (id: string) => string; onRemove: (id: string) => void }) {
  if (!recs.length) return null;
  return (
    <section className="rp-sec rp-md" data-section="md_review" aria-label="MD 도입 검토">
      <h2 className="rp-sec__title">
        MD 도입 검토 <small className="rp-md__tag">AI가 쓴 글 아님</small>
      </h2>
      <p className="small muted">MD가 리포트에 붙인 도입 검토 기록이에요. 저장할 때 MD가 넣은 값으로 계산한 결과 그대로이고, 예측이 아니에요.</p>
      {recs.map((r) => {
        const u = unitWord(r.itemId === 'F02' ? 'count' : 'kg');
        const rows = comparedOf(r);
        const loss = (r.profit ?? 0) < 0;
        return (
          <div key={r.id} className="rp-md__one">
            <div className="rp-md__head">
              <strong>
                {name(r.itemId)} <span className="small muted">{r.version}차 · {r.at.slice(0, 10)}</span>
              </strong>
              <span className={`rv-pill rv-pill--${r.decision}`}>{DECISION_LABEL[r.decision]}</span>
              <span className="rp-md__btns">
                <a className="btn fl-sm" href={toHash('reviews', r.id)}>
                  기록 전체 보기
                </a>
                <button type="button" className="btn fl-sm" onClick={() => onRemove(r.itemId)}>
                  빼기
                </button>
              </span>
            </div>
            <p className="rp-md__lead">{recordLead(r, u)}</p>
            <p className="small muted">
              비교한 공급사 {rows.length}곳 · 받은 견적 {quoteCountOf(rows)}곳
              {!r.compared?.length && ' · 비교 목록을 저장하기 전 기록이라 고른 공급사만 있어요'}
            </p>
            <ComparedTable r={r} u={u} newQuotes={[]} />
            <div className="sim-kpis rv-kpis rp-md__kpis">
              <div>
                <span>마진율 (목표 {r.target || '-'}%)</span>
                <b>{r.netMargin != null ? pct(r.netMargin) : '-'}</b>
              </div>
              <div>
                <span>손익분기 (소진율)</span>
                <b>{r.beQty != null ? `${num(r.beQty)}${u}` : '-'}</b>
                <small className="rv-kpis__who">{r.beQty != null ? `소진율 ${pct(r.beRate ?? 0)}` : '이 조건으로는 다 팔아도 손해예요'}</small>
              </div>
              <div>
                <span>{loss ? '손해' : '이익'}</span>
                <b className={r.profit == null ? 'rv-ns' : loss ? 'neg' : 'pos'}>{r.profit == null ? '-' : wonMan(Math.abs(r.profit))}</b>
                {r.quantity ? <small className="rv-kpis__who">초도 물량 {num(Number(r.quantity))}{u} 다 팔면</small> : null}
              </div>
              <div>
                <span>총 매입</span>
                <b>{r.orderAmount == null ? '-' : wonMan(r.orderAmount)}</b>
                {r.maxPurchase != null && <small className="rv-kpis__who">그때 목표 원가 {won(r.maxPurchase)}/{u}</small>}
              </div>
            </div>
            <p className="rv-memo">
              <b>MD 의견</b> {r.condition ? `보류 조건: ${r.condition}. ` : ''}
              {r.memo || <span className="muted">의견 없음</span>}
            </p>
          </div>
        );
      })}
    </section>
  );
}
