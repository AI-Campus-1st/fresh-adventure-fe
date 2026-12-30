// 화면 끝 '다음 행동' 상자 (캔버스 시안 Intel·Compare·Report: 멘토님 '다음에 뭘 할지 모름' → 화면 끝마다 다음 행동 두 개).
import type { ReactNode } from 'react';

export function NextAction({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="next-action" aria-label="다음 행동">
      <div>
        <strong>{title}</strong>
        <span>{text}</span>
      </div>
      <div className="next-action__btns">{children}</div>
    </section>
  );
}
