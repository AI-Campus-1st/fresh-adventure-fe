// 딸기 예시로 둘러보기 띠 (캔버스 시안 Intel 1/7). 첫 방문 '예시로 시작'으로 켜고, 띠의 '그만 보기'로 꺼요.
// 목업: sessionStorage 'fa.tour'에 품목 id를 남겨요. 예시 판매가·견적은 자동으로 채우지 않아요(PTS §12.2).
import { useEffect, useState } from 'react';
import { toHash } from '../../app/router';

const KEY = 'fa.tour';
const EVT = 'fa-tour';
export const TOUR_ITEM = 'F01';

export type TourStep = 'intel' | 'target' | 'suppliers' | 'compare' | 'request' | 'record' | 'recheck';
const ORDER: TourStep[] = ['intel', 'target', 'suppliers', 'compare', 'request', 'record', 'recheck'];
const NAME: Record<TourStep, string> = {
  intel: '인텔리전스',
  target: '①',
  suppliers: '②',
  compare: '③',
  request: '④',
  record: '⑤',
  recheck: '다시 검토',
};
const TEXT: Record<TourStep, string> = {
  intel: '이 화면 값은 실제 공개 자료예요. 다음 화면부터 판매가·견적·공급사는 예시예요.',
  target: '판매가와 목표 마진을 넣으면 목표 원가가 나와요. 넣는 값은 예시로 정해 보세요.',
  suppliers: '공급사·등록 단가는 예시 데이터예요. 실제 거래가가 아니에요.',
  compare: '고른 곳을 같은 기준으로 나란히 봐요. 견적·공급사는 예시예요.',
  request: '받은 견적을 넣어요. 견적 값은 예시예요.',
  record: '도입·보류·포기 중 하나로 남겨요. 보류로 남기면 다시 검토로 이어져요.',
  recheck: '보류한 기록에 새 견적을 넣어 지난번과 비교해요.',
};

export function startTour() {
  sessionStorage.setItem(KEY, TOUR_ITEM);
  window.dispatchEvent(new Event(EVT));
}
function stopTour() {
  sessionStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVT));
}

function useTour(): string | null {
  const [v, setV] = useState(() => sessionStorage.getItem(KEY));
  useEffect(() => {
    const on = () => setV(sessionStorage.getItem(KEY));
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return v;
}

export function TourBar({ step, itemId }: { step: TourStep; itemId: string }) {
  const tour = useTour();
  if (!tour || tour !== itemId) return null;
  const n = ORDER.indexOf(step) + 1;
  const next = ORDER[n];
  return (
    <div className="tour-bar" role="note">
      <strong>
        딸기 예시로 둘러보는 중 · {n}/{ORDER.length}
      </strong>
      <span className="tour-bar__text">{TEXT[step]}</span>
      <span className="tour-bar__path">
        {ORDER.map((s, i) => (
          <span key={s} className={s === step ? 'is-on' : undefined}>
            {i > 0 && ' → '}
            {NAME[s]}
          </span>
        ))}
      </span>
      {step === 'intel' && next && (
        <a className="btn primary" href={toHash('review', itemId, 'target')}>
          다음: ① 목표 원가
        </a>
      )}
      <button type="button" className="tour-bar__stop" onClick={stopTour}>
        그만 보기
      </button>
    </div>
  );
}
