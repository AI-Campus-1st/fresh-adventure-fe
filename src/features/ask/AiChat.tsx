// AI 답을 대화처럼 (12/31 혜인): 오른쪽 내 질문 말풍선, 왼쪽 AI 표시 + 이름, 생각 중 점 → 답.
// `text`를 주면 글이 써지는 효과, `children`이면 점 뒤에 부드럽게 나타나요. 숫자·문장은 그대로예요(연출만).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { pushTurn, useAskLog, whereNow, type Turn } from './askLog';
import { aiNums, aiNumsInKids } from './aiNums';

const reduceMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

interface Props {
  q: string;
  text?: string;
  children?: ReactNode;
  more?: { label: string; onClick: () => void } | null;
}

export function AiChat({ q, text, children, more }: Props) {
  const still = reduceMotion();
  const [thinking, setThinking] = useState(!still);
  const len = text?.length ?? 0;
  const [n, setN] = useState(still ? len : 0);
  useEffect(() => {
    if (still) return;
    const t = setTimeout(() => setThinking(false), 650);
    return () => clearTimeout(t);
  }, [still]);
  useEffect(() => {
    if (text === undefined || thinking || n >= len) return;
    const t = setTimeout(() => setN((x) => Math.min(len, x + 3)), 18);
    return () => clearTimeout(t);
  }, [text, thinking, n, len]);
  const done = !thinking && (text === undefined || n >= len);
  // 답이 뜨면 화면 안으로 부드럽게 데려와요.
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView?.({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
  }, [still]);
  // 답이 다 나오면 이전 대화에 남겨요 (화면에 보인 글 그대로).
  const [where] = useState(whereNow);
  const id = `${where}|${q}`;
  const ans = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => {
      const a = (text ?? ans.current?.querySelector('.ai-chat__kids > p')?.textContent ?? '').trim();
      if (a) pushTurn({ id, q, a, where });
    }, 0);
    return () => clearTimeout(t);
  }, [done, id, q, text, where]);
  const log = useAskLog().filter((t) => t.id !== id);
  return (
    <section className="ai-chat" aria-label="AI 답" ref={box}>
      {/* 12/31 사이드 패널: 이전 질문은 접지 않고 대화처럼 위에서부터 이어서 보여요. */}
      {log.map((t) => (
        <ChatTurn key={t.id} turn={t} />
      ))}
      <p className="ai-chat__me">{q}</p>
      <div className="ai-chat__ai" ref={ans}>
        <span className="ai-chat__av" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z" />
            <path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z" />
          </svg>
        </span>
        <div className="ai-chat__body">
          <span className="ai-chat__name">AI</span>
          {thinking ? (
            <span className="ai-dots" role="status" aria-label="답을 쓰는 중">
              <i />
              <i />
              <i />
            </span>
          ) : text !== undefined ? (
            <>
              <p className="ai-chat__text" aria-hidden={!done}>
                {aiNums(text.slice(0, n))}
                {!done && <span className="ai-caret" />}
              </p>
              {!done && <span className="sr-only">{text}</span>}
            </>
          ) : (
            <div className="ai-chat__kids">{aiNumsInKids(children)}</div>
          )}
          {done && text !== undefined && children}
          {done && more && (
            <button type="button" className="as-link ai-chat__more" onClick={more.onClick}>
              {more.label}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/** 지난 질문 한 번: 내 말풍선 + AI 답(화면에 보였던 글 그대로) + 어느 화면에서 물었는지. */
export function ChatTurn({ turn }: { turn: Turn }) {
  if (turn.kind === 'divider')
    return (
      <p className="ai-turn-divider" role="separator">
        <span>{turn.a}</span>
      </p>
    );
  return (
    <div className="ai-turn">
      <p className="ai-chat__me">{turn.q}</p>
      <div className="ai-chat__ai">
        <span className="ai-chat__av" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z" />
            <path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z" />
          </svg>
        </span>
        <div className="ai-chat__body">
          <span className="ai-chat__name">
            AI <span className="ai-hist__where">{turn.where}</span>
          </span>
          <p className="ai-chat__text">{turn.a}</p>
        </div>
      </div>
    </div>
  );
}
