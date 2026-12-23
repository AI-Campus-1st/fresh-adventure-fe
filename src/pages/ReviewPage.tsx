// 도입 검토 (BS03 도입 시뮬레이션; DESIGN §14.5, fe #30 이선진 화면 구성) on POST /v1/simulations.
// One screen: left '내 가정', right the conclusion, bar, four KPIs and 매입가 변동. Results are calculations under the
// MD's own assumptions, computed by the server; inputs are never filled from market prices (CLAUDE.md, PTS §11.2).
// Not in this step: 검토 기록 저장 (의견·상태·버전), 1장 내보내기, 이 기록으로 질문하기 — no records API yet.
import { useState } from 'react';
import { toHash } from '../app/router';
import { SaveReviewModal } from '../features/review/ReviewRecordParts';
import { nextVersion } from '../features/review/reviewStore';
import type { ReviewRecord } from '../services/api/reviewTypes';
import { PageHead } from '../components/common/PageHead';
import { ItemPicker } from '../features/intel/ItemPicker';
import { Pending } from '../features/intel/Section';
import '../features/intel/intel.css';
import { INPUT_LABEL, pointText } from '../features/review/labels';
import { SimHead, SimResult } from '../features/review/SimResult';
import { ReviewMole } from '../features/review/ReviewMole';
import { SimInputs } from '../features/review/SimInputs';
import { useSimulation } from '../features/review/useSimulation';
import '../features/review/review.css';
import { useApi } from '../hooks/useApi';
import type { ItemsBody } from '../services/api/intelTypes';
import type { Simulation } from '../services/api/simulationTypes';

const DESC = 'MD가 넣은 가정으로 손익분기를 계산하고, 의견과 함께 검토 기록으로 남겨요.';

function Points({ sim }: { sim: Simulation }) {
  return (
    <div className="sim-pts" aria-live="polite">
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
      {!sim.grade_checked && <p className="sim-pts__off">소싱 등급은 아직 확인하지 않아요.</p>}
    </div>
  );
}

export function ReviewPage({ itemId }: { itemId: string | null }) {
  const items = useApi<ItemsBody>('/items');
  const list = items.state === 'ok' ? items.body.data : [];
  const { draft, update, result, last, busy, retry, assumptions } = useSimulation(itemId);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<ReviewRecord | null>(null);
  const [loaded] = useState<{ item: string; version: number } | null>(() => {
    const raw = sessionStorage.getItem('fa.review.loaded');
    sessionStorage.removeItem('fa.review.loaded');
    return raw ? (JSON.parse(raw) as { item: string; version: number }) : null;
  });
  const sim = result.state === 'ok' ? result.data : null;
  const ready = sim?.status === 'available';
  const marketNote = (sim ?? last)?.notes.find((n) => n.key === 'market_price')?.text ?? null;

  const picker = (
    <ItemPicker items={list} value={itemId} onChange={(id) => (window.location.hash = toHash('review', id))} />
  );
  const head = <PageHead icon="abacus.png" title="도입 검토" description={DESC} />;

  if (!itemId) {
    return (
      <>
        {head}
        <div className="intel-bar">{picker}</div>
        <p className="muted">품목을 고르면 내 가정을 넣고 손익분기를 계산할 수 있어요.</p>
      </>
    );
  }

  let waitLine: string | null = null;
  if (result.state === 'invalid') waitLine = '입력값을 확인해 주세요';
  else if (sim && !ready)
    waitLine = sim.missing_inputs.length
      ? `${sim.missing_inputs.map((k) => INPUT_LABEL[k]).join(', ')} 값을 넣으면 계산해요`
      : (sim.na_reason ?? '계산하지 못했어요');
  else if (!sim && result.state === 'idle') waitLine = '계산하는 중…';
  // Required inputs still empty: the mole with glasses, receipt and pencil waits beside the line (DESIGN §14.5).
  const waitingForInputs = result.state === 'ok' && !ready && (sim?.missing_inputs.length ?? 0) > 0;

  return (
    <>
      {head}
      {loaded && loaded.item === itemId && (
        <p className="rv-loaded">v{loaded.version} 입력값을 불러왔어요. 지금 데이터와 계산식으로 다시 계산한 결과예요.</p>
      )}
      {saved && (
        <p className="rv-toast" role="status">
          도입 검토 기록을 저장했어요 (v{saved.version}). <a href={toHash('reviews', saved.review_id)}>기록 보기 ›</a>
        </p>
      )}
      {saving && (
        <SaveReviewModal
          itemId={itemId}
          assumptions={assumptions}
          version={nextVersion(itemId)}
          onClose={() => setSaving(false)}
          onSaved={(rec) => {
            setSaving(false);
            setSaved(rec);
          }}
        />
      )}
      <div className="sim-page">
        <SimInputs
          draft={draft}
          onChange={update}
          sim={sim ?? last}
          current={sim !== null}
          errors={result.state === 'invalid' ? result.fields : {}}
          marketNote={marketNote}
          picker={picker}
          points={ready && sim ? <Points sim={sim} /> : null}
        />
        <div className="sim-main" aria-busy={busy}>
          <div className="sim-top">
            {result.state === 'error' ? (
              <p className="say" role="alert">
                계산하지 못했어요.{' '}
                <button type="button" className="btn" onClick={retry}>
                  다시 시도
                </button>
              </p>
            ) : ready && sim ? (
              <SimHead sim={sim} itemName={list.find((i) => i.item_id === itemId)?.item_name_ko ?? null} />
            ) : waitingForInputs ? (
              <div className="sim-wait sim-wait--mole">
                <ReviewMole size={200} />
                <p className="say">{waitLine}</p>
              </div>
            ) : (
              <p className="say sim-wait">{waitLine}</p>
            )}
          </div>
          {ready && sim && <SimResult sim={sim} />}
          {result.state === 'error' && <p className="load-error">{result.message}</p>}
        </div>
      </div>
      <section className="sim-rec">
        <div className="sim-rec__actions">
          <a className="btn" href={toHash('intel', itemId)}>
            상품 인텔리전스
          </a>
          <a className="btn" href={toHash('history')}>
            기록
          </a>
          <button
            type="button"
            className="btn primary"
            onClick={() => setSaving(true)}
            disabled={!ready}
            title={ready ? undefined : '계산이 끝나면 저장할 수 있어요'}
          >
            의견 쓰고 저장
          </button>
        </div>
        <Pending>1장 내보내기, 이 기록으로 질문하기는 다음 단계에서 열려요.</Pending>
        <p className="sim-foot">시뮬레이션 결과와 검토 상태는 소싱 등급·브리핑·정렬에 쓰지 않아요. AI는 입력값을 대신 만들거나 추정하지 않아요.</p>
      </section>
    </>
  );
}
