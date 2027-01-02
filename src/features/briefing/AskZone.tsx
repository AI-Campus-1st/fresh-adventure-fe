// 질문하기 (DESIGN v0.7.1 §14.1 row 5): question box, `리서치 시작`, and briefing question chips. A chip only fills the
// box, never sends (12/31: it replaces the text; the `제안:` line is gone).
// No keyword buttons (main #65). `리서치 시작` (or Ctrl/⌘+Enter) sends the question through `onSend` (AI 소싱 page: a report
// draft, AI02, then the report page); without `onSend` the button stays disabled.
import { useId, useState } from 'react';
import { MAX_QUESTION } from '../research/startDraft';

interface AskZoneProps {
  /** Chip label (`이번 주 브리핑으로 질문하기` or `'관심 급상승' 브리핑으로 질문하기`). */
  chipsLabel: string;
  questions: string[];
  /** Send the question (AI02 report draft). */
  onSend?: (question: string) => void;
  /** The question is being sent: the button waits. */
  busy?: boolean;
  /** Why the last question could not be sent. */
  error?: string | null;
  /** 캔버스 시안 Ask: 보내기 전에 어디로 갈지 한 줄, 보내기 버튼 이름, 아래 안내. */
  describe?: (q: string) => { preview: string; label: string; note: string } | null;
}

export function AskZone({ chipsLabel, questions, onSend, busy = false, error = null, describe }: AskZoneProps) {
  const fieldId = useId();
  const [draft, setDraft] = useState('');

  const canSend = Boolean(onSend) && !busy && draft.trim().length > 0;
  const d = describe && draft.trim() ? describe(draft.trim()) : null;
  // 12/31 사이드 패널: 대화창처럼 보내면 칸을 비워요.
  const send = () => {
    if (!canSend) return;
    onSend?.(draft.trim());
    setDraft('');
  };

  const place = (q: string) => setDraft(q);

  // 12/30 혜인: 큰 상자 대신 글래스 알약 한 줄. 열릴 화면 안내·제안 줄은 입력할 때만, 안내 문구는 알약 아래 한 줄.
  return (
    <section className="ask-zone ask-zone--pill" aria-labelledby="ask-title">
      <h2 id="ask-title" className="sr-only">
        질문하기
      </h2>
      <div className="ask ask-glass ask-glass--home">
        <svg className="ask-glass__ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M20 11a8 8 0 1 1-3-6.2" />
          <path d="M16.5 16.5L21 21" />
          <path d="M19 2.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill="currentColor" stroke="none" />
        </svg>
        <label htmlFor={fieldId} className="sr-only">
          질문
        </label>
        <input
          id={fieldId}
          maxLength={MAX_QUESTION}
          value={draft}
          autoComplete="off"
          placeholder={describe ? '품목이나 궁금한 점을 물어보세요' : '찾고 싶은 품목이나 조건을 물어보세요'}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button type="button" className="send-btn" disabled={!canSend} onClick={send} aria-label={d?.label ?? '리서치 시작'} title={d?.label ?? '리서치 시작'}>
          ↑
        </button>
      </div>
      {/* 12/31 혜인: 보내기 전 안내 줄('→ AI가 짧게 답해요…')·제안 줄·아래 안내 문구는 뺌. 칩은 칸을 바로 채워요. 어디로 가는지는 보내기 버튼 이름(title)에 남아요. */}
      {busy && <p className="ask-note small">질문을 보내고 있어요.</p>}
      {!onSend && <p className="ask-note small">AI 소싱 질문은 연결 준비 중이에요.</p>}
      {error ? (
        <p className="load-error" role="alert" data-testid="ask-error">
          {error}
        </p>
      ) : null}
      {questions.length ? (
        <div className="ask-chips" role="group" aria-label={chipsLabel}>
          {questions.map((q) => (
            <button key={q} type="button" className="ask-chip" onClick={() => place(q)}>
              {q}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
