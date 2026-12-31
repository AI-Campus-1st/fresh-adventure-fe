// 12/31 혜인: 리포트 결론 구역에 도입 검토 기록 붙이기 (MD가 [리포트에 붙이기]를 누를 때만).
// AI가 쓴 글이 아니라 저장할 때의 서버 계산값을 그대로 보여 줘요(여기서 새로 계산하지 않음). AI에게 보내지도 않아요.
// 붙인 표시는 이 브라우저에만 남아요(팀원에게 보이려면 서버에 칸이 필요 — 동결 뒤). 기록은 지금 목업 localStorage, 나중엔 GET /v1/reviews?latest_only.
import { useState } from 'react';
import { toHash } from '../../app/router';
import { DECISION_LABEL, readAllRecords, type RecordVersion } from '../records/reviewRecords';
import { pct, unitWord, won, wonMan } from '../review/labels';
import '../records/records.css';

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

/** 결론 품목 한 줄: 이름 [근거 더 보기] … [도입 검토하기 →]. 기록이 있으면 민트 칸 + 기록 안내 + [리포트에 붙이기]. */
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
            {day(rec.at)}에 도입 검토한 기록이 있어요 · {DECISION_LABEL[rec.decision]} · {rec.version}차{on ? ' · 아래에 붙였어요' : ''}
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
          <a className="btn primary" href={toHash('review', itemId, 'target')}>
            도입 검토하기 →
          </a>
        )}
      </div>
    </div>
  );
}

/** 결론 아래 붙인 기록 표. */
export function AttachedReviews({ recs, name, onRemove }: { recs: RecordVersion[]; name: (id: string) => string; onRemove: (id: string) => void }) {
  if (!recs.length) return null;
  return (
    <div className="rp-att">
      <div className="rp-att__head">
        <strong>도입 검토 기록</strong>
        <span className="small muted">MD가 붙인 기록이에요. AI가 쓴 글이 아니고, 저장할 때의 계산 결과 그대로예요. MD가 넣은 값으로 계산한 결과이고 예측이 아니에요.</span>
      </div>
      <div className="table-wrap">
        <table className="data-table rp-att__table">
          <thead>
            <tr>
              <th scope="col">품목 · 차수</th>
              <th scope="col">결정</th>
              <th scope="col">공급사</th>
              <th scope="col" className="num">
                매입가
              </th>
              <th scope="col" className="num">
                그때 목표 원가
              </th>
              <th scope="col" className="num">
                판매가
              </th>
              <th scope="col" className="num">
                마진율 (목표)
              </th>
              <th scope="col" className="num">
                이익·손해
              </th>
              <th scope="col">
                <span className="sr-only">열기·빼기</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {recs.map((r) => {
              const u = unitWord(r.itemId === 'F02' ? 'count' : 'kg');
              return (
                <tr key={r.id}>
                  <td>
                    <b>{name(r.itemId)}</b>
                    <div className="small muted">
                      {r.version}차 · {r.at.slice(0, 10)}
                    </div>
                  </td>
                  <td>
                    <span className={`rv-pill rv-pill--${r.decision}`}>{DECISION_LABEL[r.decision]}</span>
                  </td>
                  <td className="small">{r.supplierName || '-'}</td>
                  <td className="num">
                    {won(r.price)}/{u}
                  </td>
                  <td className="num">{r.maxPurchase != null ? `${won(r.maxPurchase)}/${u}` : '-'}</td>
                  <td className="num">{r.selling ? won(Number(r.selling)) : '-'}</td>
                  <td className="num">
                    {r.netMargin != null ? pct(r.netMargin) : '-'}
                    {r.target ? <span className="small muted"> ({r.target}%)</span> : null}
                  </td>
                  <td className="num">{r.profit == null ? '-' : `${r.profit < 0 ? '손해 ' : '이익 '}${wonMan(Math.abs(r.profit))}`}</td>
                  <td className="nowrap">
                    <a className="btn fl-sm" href={toHash('reviews', r.id)}>
                      기록 열기
                    </a>{' '}
                    <button type="button" className="btn fl-sm" onClick={() => onRemove(r.itemId)}>
                      빼기
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
