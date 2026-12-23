// 도입 검토 기록 (DESIGN v0.7.16 §14.6, main #186 (a)): latest version per item, and one record read-only.
// PREVIEW: records come from this browser (features/review/reviewStore.ts) until GET /v1/reviews (be, 12/29).
import { toHash } from '../app/router';
import { InfoTitle } from '../components/common/InfoTitle';
import { PageHead } from '../components/common/PageHead';
import '../features/intel/intel.css';
import { SavedInputs, StatusChip, loadIntoReview, savedAt } from '../features/review/ReviewRecordParts';
import { SimHead, SimResult } from '../features/review/SimResult';
import { pointText } from '../features/review/labels';
import { getReview, listByItem } from '../features/review/reviewStore';
import '../features/review/review.css';

const DESC = '도입 검토에서 저장한 기록이에요. 저장할 때의 결과 그대로 남아요.';

export function ReviewRecordPage({ reviewId }: { reviewId: string }) {
  const rec = getReview(reviewId);
  if (!rec) {
    return (
      <>
        <PageHead icon="spiral_notepad.png" title="기록" description={DESC} />
        <p>
          이 기록을 찾을 수 없어요. <a href={toHash('history')}>기록 ›</a>
        </p>
      </>
    );
  }
  const sim = rec.result;
  const others = listByItem(rec.item_id).filter((r) => r.review_id !== rec.review_id);
  return (
    <>
      <nav className="crumb small">
        <a href={toHash('history')}>기록</a> ›{' '}
        <b>
          {rec.item_name} 도입 검토 v{rec.version}
        </b>
      </nav>
      <div className="rv-rec-head">
        <h1>
          {rec.item_name} <span className="rv-rec-head__v">v{rec.version}</span> <StatusChip status={rec.status} />
        </h1>
        <InfoTitle
          as="h2"
          className="rv-rec-meta small muted"
          title={`${savedAt(rec.saved_at)} 저장 · 데이터 기준 ${rec.as_of ? rec.as_of.slice(0, 10) : '-'}`}
          label="계산식 보기"
          info={
            <>
              계산식 {rec.formula_version}. 저장할 때 쓴 계산 방식이에요. 계산식이 바뀌어도 이 기록은 그때 값 그대로예요.
            </>
          }
        />
      </div>
      <div className="rv-rec-note">
        <p>저장할 때의 입력값과 결과예요. 지금 데이터로 다시 계산하지 않아요.</p>
        <p className="rv-rec-note__op">
          <b>MD 의견</b> {rec.opinion.trim() ? rec.opinion : <span className="muted">의견 없음</span>}
        </p>
      </div>
      <div className="sim-page">
        <div>
          <SavedInputs assumptions={rec.assumptions} base={sim.base_unit} />
          <div className="sim-pts">
            <h2>확인할 점</h2>
            {sim.review_points.length ? (
              <ul>
                {sim.review_points.map((p) => (
                  <li key={p.id}>{pointText(p)}</li>
                ))}
              </ul>
            ) : (
              <p>해당하는 검토 포인트가 없어요. 도입해도 된다는 뜻은 아니에요.</p>
            )}
          </div>
        </div>
        <div className="sim-main">
          <div className="sim-top">
            {sim.status === 'available' ? <SimHead sim={sim} itemName={rec.item_name} /> : <p className="say">{sim.na_reason ?? '계산하지 못한 기록이에요'}</p>}
          </div>
          {sim.status === 'available' && <SimResult sim={sim} />}
        </div>
      </div>
      <section className="sim-rec">
        <div className="sim-rec__actions">
          <button type="button" className="btn primary" onClick={() => loadIntoReview(rec)}>
            이 값으로 다시 검토 ›
          </button>
          {others.length > 0 && (
            <span className="small">
              다른 버전{' '}
              {others.map((o, i) => (
                <span key={o.review_id}>
                  {i > 0 && ' · '}
                  <a href={toHash('reviews', o.review_id)}>v{o.version}</a>
                </span>
              ))}
            </span>
          )}
        </div>
        <p className="sim-foot">시뮬레이션 결과와 검토 상태는 소싱 등급·브리핑·정렬에 쓰지 않아요.</p>
      </section>
    </>
  );
}
