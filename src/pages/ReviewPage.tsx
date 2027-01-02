// 도입 검토 (BS03 도입 시뮬레이션; DESIGN §14.5, fe #30 이선진 화면 구성) on POST /v1/simulations.
// One screen: left '내 가정', right the conclusion, bar, four KPIs and 매입가 변동. Results are calculations under the
// MD's own assumptions, computed by the server; inputs are never filled from market prices (CLAUDE.md, PTS §11.2).
// Not in this step: 검토 기록 저장 (의견·상태·버전), 1장 내보내기, 이 기록으로 질문하기 — no records API yet.
import { PdfButton } from '../components/common/PdfSave';
import { toHash, type ReviewStep } from '../app/router';
import { PageHead } from '../components/common/PageHead';
import { ItemPicker } from '../features/intel/ItemPicker';
import { ItemPickCard } from '../features/intel/ItemPickCard';
import { ItemTitle } from '../features/review/ItemTitle';
import { useOpenItems } from '../features/ask/openItems';
import '../features/intel/intel.css';
import { INPUT_LABEL, pointText } from '../features/review/labels';
import { PriceBasisFilter, SimHead, SimKpis, SimResult } from '../features/review/SimResult';
import { ReviewMole } from '../features/review/ReviewMole';
import { SimInputs } from '../features/review/SimInputs';
import { KamisHistoryStrip, TargetCost } from '../features/review/TargetBlocks';
import { useSimulation } from '../features/review/useSimulation';
import { StepBar } from '../features/review/StepBar';
import { TargetStep } from '../features/review/TargetStep';
import { SuppliersStep } from '../features/review/SuppliersStep';
import { CompareStep } from '../features/review/CompareStep';
import { RequestStep } from '../features/review/RequestStep';
import { RecheckStep, RecordStep } from '../features/review/RecordStep';
import { priceOf, shipExtra, useFlow } from '../features/review/flow';
import { num, unitWord, won } from '../features/review/labels';
import { josa } from '../features/briefing/format';
import { useEffect, useState, type ReactElement } from 'react';
import { useAsk } from '../features/ask/askState';
import { TourBar, type TourStep } from '../features/tour/TourBar';
import { ReviewAsk } from '../features/review/ReviewAsk';
import '../features/review/review.css';
import { useApi } from '../hooks/useApi';
import type { ItemsBody } from '../services/api/intelTypes';
import type { Simulation } from '../services/api/simulationTypes';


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

export function ReviewPage({ itemId, step = 'target' }: { itemId: string | null; step?: ReviewStep }) {
  const items = useApi<ItemsBody>('/items');
  const list = items.state === 'ok' ? items.body.data : [];
  const { draft, update, promo, setPromo, target, setTarget, basis, setBasis, result, last, busy, retry } = useSimulation(itemId);
  const sim = result.state === 'ok' ? result.data : null;
  const ready = sim?.status === 'available';
  const marketNote = (sim ?? last)?.notes.find((n) => n.key === 'market_price')?.text ?? null;
  const [flow] = useFlow(itemId ?? '');
  const ask = useAsk();
  const openItems = useOpenItems();
  // 자세히 보기: ③에서 누른 공급사 단가를 매입가 칸에 넣어 지금 계산 화면을 그대로 써요 (시안 Detail).
  const [detailId, detailPrice] = (flow.detail ?? '').split('@');
  const detailPick = flow.picks.find((p) => p.id === detailId) ?? null;
  const detailValue = detailPick ? (detailPrice ? Number(detailPrice) : priceOf(detailPick, flow)) : null;
  const detailShipExtra = step === 'detail' && detailPick ? shipExtra(flow.quotes[detailPick.id]?.terms) : false;
  // 수박(F02)은 개로 팔아요 (fe #94 리뷰, 민지 6번). 계산이 오면 서버 base_unit, 그 전에는 품목으로.
  const detailUnit = unitWord(sim?.base_unit ?? last?.base_unit ?? (itemId === 'F02' ? 'count' : 'kg'));
  useEffect(() => {
    if (step === 'detail' && detailValue !== null) update('purchase_price', { value: String(detailValue) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, flow.detail]);

  // 품목 바꾸기 (12/30 혜인): ① 목표 원가에서는 바로 바꾸고, ②부터는 묻고 나서 새 품목의 ①로 가요.
  const [switchTo, setSwitchTo] = useState<string | null>(null);
  const nameOf = (id: string | null) => list.find((i) => i.item_id === id)?.item_name_ko ?? '이 품목';
  const picker = (
    <ItemPicker
      items={list}
      value={itemId}
      onChange={(id) => {
        if (!itemId || step === 'target') window.location.hash = toHash('review', id, 'target');
        else if (id !== itemId) setSwitchTo(id);
      }}
    />
  );
  const head = (
    <>
      {/* 1/2 혜인: 상품 인텔리전스처럼 '[수박 ⌄] 도입 검토' — 품목은 제목 안에서 바꿔요(②부터는 바꿀지 먼저 물어요). */}
      <PageHead
        icon="abacus.png"
        title={
          itemId && list.length ? (
            <span className="ts-title">
              <ItemTitle itemName={nameOf(itemId)} picker={picker} /> 도입 검토
            </span>
          ) : (
            '도입 검토'
          )
        }
        description={null}
        aside={itemId && list.length ? <PdfButton /> : undefined}
      />
      {switchTo && (
        <SwitchItemDialog
          from={nameOf(itemId)}
          to={nameOf(switchTo)}
          onCancel={() => setSwitchTo(null)}
          onConfirm={() => {
            const id = switchTo;
            setSwitchTo(null);
            window.location.hash = toHash('review', id, 'target');
          }}
        />
      )}
    </>
  );

  if (!itemId) {
    return (
      <>
        {head}
        {/* 1/2 혜인(품목 선택 강조 시안): 품목 고르기 카드를 첫 할 일로. 고르기 전에는 단계 표시를 두지 않아요(1/2 혜인). 도입 검토는 16개 모두 열려요. */}
        <ItemPickCard
          items={list}
          heading="어떤 품목을 도입 검토할까요?"
          sub="품목을 고르면 ① 목표 원가부터 시작해요. 시작값은 미리 채워져 있어요."
          brief={openItems.brief}
          recent={openItems.recent}
          askExample="딸기 목표 원가 잡아 줘"
          onPick={(id) => (window.location.hash = toHash('review', id, 'target'))}
        />
      </>
    );
  }

  // 사이드 패널: 말로 값 바꾸기 (1/1 혜인). 품목을 바꾸면 새로.
  const askPanel = (
    <ReviewAsk
      key={itemId}
      itemId={itemId}
      step={step}
      unit={unitWord(sim?.base_unit ?? last?.base_unit ?? (itemId === 'F02' ? 'count' : 'kg'))}
      draft={draft}
      update={update}
      target={target}
      setTarget={setTarget}
    />
  );
  const steps = <StepBar step={step} />;
  const bar = (
    <>
      {askPanel}
      {step !== 'detail' && <TourBar step={step as TourStep} itemId={itemId} />}
    </>
  );

  if (step === 'target') {
    return (
      <>
        {head}
        {bar}
        {ask.quoteWhy !== null && (
          <div className="ask-answer">
            <span className="ask-answer__q">질문으로 열었어요</span>
            <p>{ask.quoteWhy}품목만 채워서 열었어요. 판매가와 목표 마진을 넣어 주세요. 시세는 참고로만 보여요.</p>
          </div>
        )}
        <TargetStep
          itemId={itemId}
          itemName={list.find((i) => i.item_id === itemId)?.item_name_ko ?? '이 품목'}
          draft={draft}
          update={update}
          promo={promo}
          setPromo={setPromo}
          target={target}
          setTarget={setTarget}
          picker={picker}
          steps={steps}
        />
      </>
    );
  }

  const itemName = list.find((i) => i.item_id === itemId)?.item_name_ko ?? '이 품목';
  const fp = { itemId, itemName, draft, promo, target, picker, steps };
  const flowScreens: Partial<Record<ReviewStep, ReactElement>> = {
    suppliers: <SuppliersStep {...fp} />,
    compare: <CompareStep {...fp} />,
    request: <RequestStep {...fp} />,
    record: <RecordStep {...fp} />,
    recheck: <RecheckStep {...fp} />,
  };
  if (flowScreens[step]) {
    return (
      <>
        {head}
        {step !== 'recheck' ? bar : (
          <>
            {askPanel}
            <TourBar step="recheck" itemId={itemId} />
          </>
        )}
        {flowScreens[step]}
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
      {askPanel}
      <div className="fl-row fl-row--start">
        <a href={toHash('review', itemId, 'compare')}>‹ 매입 조건 비교로</a>
      </div>
      {detailPick && detailValue !== null && (
        <div className="ts-head">
          <h1>
            {detailPick.name} · {itemName} {won(detailValue)}/{detailUnit} × {draft.quantity.value ? `${num(Number(draft.quantity.value))}${detailUnit}` : '-'}
          </h1>
        </div>
      )}
      <div className="sim-page">
        <SimInputs
          compact
          draft={draft}
          onChange={update}
          sim={sim ?? last}
          current={sim !== null}
          errors={result.state === 'invalid' ? result.fields : {}}
          marketNote={marketNote}
          points={ready && sim ? <Points sim={sim} /> : null}
          promo={promo}
          onPromo={setPromo}
          promoErr={result.state === 'invalid' ? result.promo : undefined}
          target={target}
          onTarget={setTarget}
          targetErr={result.state === 'invalid' ? result.target : undefined}
        />
        <div className="sim-main" aria-busy={busy}>
          {promo.trim() !== '' && (
            <PriceBasisFilter regular={draft.selling_price.value} promo={promo} basis={basis} onPick={setBasis} />
          )}
          <div className="sim-top">
            {result.state === 'error' ? (
              <p className="say" role="alert">
                계산하지 못했어요.{' '}
                <button type="button" className="btn" onClick={retry}>
                  다시 시도
                </button>
              </p>
            ) : ready && sim ? (
              <SimHead sim={sim} itemName={list.find((i) => i.item_id === itemId)?.item_name_ko ?? null} noSub />
            ) : waitingForInputs ? (
              <div className="sim-wait sim-wait--mole">
                <ReviewMole size={200} />
                <p className="say">{waitLine}</p>
              </div>
            ) : (
              <p className="say sim-wait">{waitLine}</p>
            )}
          </div>
          {/* 12/31 혜인: 남는 돈 → 핵심 지표 4칸 → 목표 원가 → 그래프 순서.
              1/2 혜인: 그래프도 ①과 같은 순서 — 24개월 시세와 비교 → 매입가별 이익 → 손익분기 판매가 → 판매가 구성 */}
          {ready && sim && sim.revenue !== null && sim.profit !== null && <SimKpis sim={sim} withHead target={target} extraShip={detailShipExtra} />}
          {sim && <TargetCost sim={sim} promo={basis === 'promo'} />}
          {ready && sim && <KamisHistoryStrip sim={sim} compact />}
          {ready && sim && <SimResult sim={sim} promo={basis === 'promo'} hideKpis />}
          {result.state === 'error' && <p className="load-error">{result.message}</p>}
        </div>
      </div>
      <div className="sim-next">
        <a className="btn" href={toHash('review', itemId, 'compare')}>
          ← 다른 공급사와 비교
        </a>
        <a className="btn primary" href={toHash('review', itemId, 'compare')}>
          {detailPick ? `${detailPick.name} ` : ''}견적 요청서 쓰기 →
        </a>
      </div>
      {/* 12/31 혜인: 맨 아래 '상품 인텔리전스' 버튼·'다음 단계에서 열려요' 상자·브리핑 문장은 뺐어요 */}
    </>
  );
}

/** ②~⑤에서 품목을 바꿀 때 묻는 창. 지금 품목에서 넣은 값은 이 브라우저에 남아요(⑤에서 저장한 것만 도입 검토 기록이에요). */
function SwitchItemDialog({ from, to, onCancel, onConfirm }: { from: string; to: string; onCancel: () => void; onConfirm: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onCancel]);
  return (
    <div className="rv-dlg__back" onClick={onCancel}>
      <div className="rv-dlg" role="alertdialog" aria-modal="true" aria-labelledby="rv-dlg-t" aria-describedby="rv-dlg-d" onClick={(e) => e.stopPropagation()}>
        <h2 id="rv-dlg-t">{to}{roJosa(to)} 바꿀까요?</h2>
        <div id="rv-dlg-d">
          <p>{to}{josa(to, '은', '는')} 목표 원가부터 처음 시작해요.</p>
          <p>
            {from}에서 넣은 값(목표 원가·고른 공급사·받은 견적)은 그대로 남아요. {from}{josa(from, '을', '를')} 다시 고르면 이어서 할 수 있어요.
          </p>
        </div>
        <div className="rv-dlg__btns">
          <button type="button" className="btn" onClick={onCancel}>
            취소
          </button>
          <button type="button" className="btn primary" onClick={onConfirm} autoFocus>
            확인
          </button>
        </div>
      </div>
    </div>
  );
}

/** '으로/로': 받침이 없거나 ㄹ 받침이면 '로' (감귤로·마늘로), 그 밖의 받침은 '으로' (수박으로). */
function roJosa(word: string): string {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  if (c < 0 || c > 11171) return '로';
  const jong = c % 28;
  return jong === 0 || jong === 8 ? '로' : josa(word, '으로', '로');
}
