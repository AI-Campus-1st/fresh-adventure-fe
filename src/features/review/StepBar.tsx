// 도입 검토 단계 바 (main #202 §1, 기획안 v5.6 §4.1·§4.7·§4.9; 캔버스 시안 Step1·Suppliers의 위 줄).
// 캔버스 시안 순서: ① 목표 원가 → ② 공급사 찾기 → ③ 매입 조건 비교 → ④ 요청·견적 받기 → ⑤ 결정·기록. 어느 단계든 바로 갈 수 있어요
// (견적을 기다리지 않고 넘어가기, 한승 #194). 완료 표시는 하지 않아요: 단계를 끝냈는지 서버가 알려 주지 않아요.
import type { ReactNode } from 'react';
import { toHash, type ReviewStep } from '../../app/router';

export const STEP_LABEL: Record<ReviewStep, string> = {
  target: '목표 원가',
  suppliers: '공급사 찾기',
  compare: '매입 조건 비교',
  request: '요청·견적 받기',
  record: '결정·기록',
  detail: '자세히 보기',
  recheck: '다시 검토',
};
const ORDER: ReviewStep[] = ['target', 'suppliers', 'compare', 'request', 'record'];

export const nextStep = (s: ReviewStep): ReviewStep | null => ORDER[ORDER.indexOf(s) + 1] ?? null;
export const prevStep = (s: ReviewStep): ReviewStep | null => ORDER[ORDER.indexOf(s) - 1] ?? null;

const STEP_NAME: Partial<Record<ReviewStep, string>> = {
  target: '목표 원가',
  suppliers: '공급사 찾기',
  compare: '매입 조건 비교',
  request: '요청·견적 받기',
  record: '결정·기록',
};

/** 번호 동그라미를 선으로 이은 단계 표시. 지나온 단계는 ✓, 지금 단계는 진하게, 남은 단계는 회색이에요.
 * 누를 수는 없어요(1/1 혜인: 단계 이동은 아래 버튼으로만). 자세히 보기·다시 검토는 단계 밖이라 지금 단계를 표시하지 않아요. */
export function StepBar({ step }: { step: ReviewStep }) {
  const cur = ORDER.indexOf(step);
  return (
    <nav className="sim-steps" aria-label="도입 검토 단계">
      <ol>
        {ORDER.map((s, i) => {
          const state = cur < 0 ? 'todo' : i < cur ? 'done' : i === cur ? 'now' : 'todo';
          return (
            <li key={s} className={`is-${state}`}>
              <span className="sim-steps__item" aria-current={state === 'now' ? 'step' : undefined}>
                <span className="sim-steps__dot" aria-hidden="true">
                  {state === 'done' ? '✓' : i + 1}
                </span>
                <span className="sim-steps__name">
                  {STEP_NAME[s]}
                  {state === 'done' && <span className="sr-only"> (지나온 단계)</span>}
                </span>
              </span>
            </li>
          );
        })}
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

/** 단계 이동 바 (1/1 혜인 A안): 본문 아래에 붙어 스크롤과 상관없이 늘 보여요. 멘토(12/28)가 다음 단계가 있는지 몰랐던 문제.
 * 왼쪽 이전 단계, 가운데 지금 상태 한 줄, 오른쪽 다음 단계(브랜드 그라데이션 큰 버튼). 단계 이동은 이 바로만 해요. */
export function NextBar({
  itemId,
  back,
  status,
  extra,
  next,
}: {
  itemId: string;
  back?: { step: ReviewStep; label: string };
  status?: ReactNode;
  extra?: ReactNode;
  next?: { step: ReviewStep; label: string };
}) {
  return (
    <nav className="step-nav" aria-label="단계 이동">
      {back ? (
        <a className="step-nav__back" href={toHash('review', itemId, back.step)}>
          ← {back.label}
        </a>
      ) : (
        <span />
      )}
      <span className="step-nav__status">{status}</span>
      {extra}
      {next && (
        <a className="btn primary step-nav__go" href={toHash('review', itemId, next.step)}>
          {next.label} →
        </a>
      )}
    </nav>
  );
}
