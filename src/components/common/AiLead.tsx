// 화면 맨 처음 한 줄 요약 (1/2 혜인): AI가 말하는 모양(✦ 아이콘)으로 제목 바로 아래에. 이름('AI 소싱')은 넣지 않아요.
// 문장은 서버 값으로 규칙에 따라 만든 것이에요(LLM 아님). 후보 비교·상품 인텔리전스에서 써요.
import type { ReactNode } from 'react';

export function AiLead({ children, busy = false }: { children: ReactNode; busy?: boolean }) {
  return (
    <div className="ai-lead" aria-busy={busy}>
      <span className="ai-chat__av" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z" />
          <path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z" />
        </svg>
      </span>
      <p className="ai-lead__text">{children}</p>
    </div>
  );
}
