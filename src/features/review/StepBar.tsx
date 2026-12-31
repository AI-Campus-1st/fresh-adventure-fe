// 도입 검토 단계 바 (main #202 §1, 기획안 v5.6 §4.1·§4.7·§4.9; 캔버스 시안 Step1·Suppliers의 위 줄).
// 캔버스 시안 순서: ① 목표 원가 → ② 공급사 찾기 → ③ 매입 조건 비교 → ④ 요청·견적 받기 → ⑤ 결정·기록. 어느 단계든 바로 갈 수 있어요
// (견적을 기다리지 않고 넘어가기, 한승 #194). 완료 표시는 하지 않아요: 단계를 끝냈는지 서버가 알려 주지 않아요.
import { toHash, type ReviewStep } from '../../app/router';

export const STEP_LABEL: Record<ReviewStep, string> = {
  target: '① 목표 원가',
  suppliers: '② 공급사 찾기',
  compare: '③ 매입 조건 비교',
  request: '④ 요청·견적 받기',
  record: '⑤ 결정·기록',
  detail: '자세히 보기',
  recheck: '다시 검토',
};
const ORDER: ReviewStep[] = ['target', 'suppliers', 'compare', 'request', 'record'];

export const nextStep = (s: ReviewStep): ReviewStep | null => ORDER[ORDER.indexOf(s) + 1] ?? null;
export const prevStep = (s: ReviewStep): ReviewStep | null => ORDER[ORDER.indexOf(s) - 1] ?? null;

export function StepBar({ itemId, step }: { itemId: string; step: ReviewStep }) {
  return (
    <nav className="sim-steps" aria-label="도입 검토 단계">
      <ol>
        {ORDER.map((s) => (
          <li key={s}>
            <a href={toHash('review', itemId, s)} aria-current={s === step ? 'step' : undefined}>
              {STEP_LABEL[s]}
              {ORDER.indexOf(s) < ORDER.indexOf(step) ? ' ✓' : ''}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** 단계 아래 '다음' 줄: 왼쪽 이전 단계, 오른쪽 다음 단계 버튼과 한 줄 설명. */
export function StepNext({ itemId, step, say }: { itemId: string; step: ReviewStep; say?: string }) {
  const prev = prevStep(step);
  const next = nextStep(step);
  return (
    <div className="sim-next">
      {prev ? (
        <a className="btn" href={toHash('review', itemId, prev)}>
          ← {STEP_LABEL[prev]}
        </a>
      ) : (
        <span />
      )}
      {next && (
        <div className="sim-next__go">
          {say && <span>{say}</span>}
          <a className="btn primary" href={toHash('review', itemId, next)}>
            {STEP_LABEL[next]} →
          </a>
        </div>
      )}
    </div>
  );
}
