// 질문하기 (DESIGN v0.7.1 §14.1 row 5): question box, `리서치 시작`, and briefing question chips. A chip only fills the
// box, never sends; if the box already has text, the chip is offered as a `제안:` line instead of overwriting.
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
}

export function AskZone({ chipsLabel, questions, onSend, busy = false, error = null }: AskZoneProps) {
  const fieldId = useId();
  const [draft, setDraft] = useState('');
  const [suggest, setSuggest] = useState<string | null>(null);

  const canSend = Boolean(onSend) && !busy && draft.trim().length > 0;
  const send = () => {
    if (canSend) onSend?.(draft.trim());
  };

  const place = (q: string) => {
    if (draft.trim()) setSuggest(q);
    else {
      setDraft(q);
      setSuggest(null);
    }
  };

  return (
    <section className="ask-zone" aria-labelledby="ask-title">
      <h2 id="ask-title" className="ask-title">
        질문하기
      </h2>
      <div className="ask">
        <label htmlFor={fieldId} className="sr-only">
          질문
        </label>
        <textarea
          id={fieldId}
          rows={3}
          maxLength={MAX_QUESTION}
          value={draft}
          placeholder="찾고 싶은 품목이나 조건을 적어 주세요. 예: 봄에 새로 들여올 만한 과일 뭐 있어?"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              send();
            }
          }}
        />
        {suggest ? (
          <div className="suggest-line">
            <button
              type="button"
              className="as-link"
              onClick={() => {
                setDraft(suggest);
                setSuggest(null);
              }}
            >
              제안: {suggest}
            </button>
            <button type="button" className="suggest-x" aria-label="제안 닫기" onClick={() => setSuggest(null)}>
              ×
            </button>
          </div>
        ) : null}
        <div className="ask-row">
          <span className="small">{onSend ? (busy ? '질문을 보내고 있어요.' : 'AI 응답은 검증 전이에요. 숫자는 서버 분석 값을 그대로 써요.') : 'AI 소싱 질문은 연결 준비 중이에요.'}</span>
          <button type="button" className="send-btn" disabled={!canSend} onClick={send}>
            리서치 시작 ↑
          </button>
        </div>
        {error ? (
          <p className="load-error" role="alert" data-testid="ask-error">
            {error}
          </p>
        ) : null}
      </div>
      {questions.length ? (
        <div className="ask-qs">
          <span className="small">{chipsLabel}</span>
          <div className="ask-chips">
            {questions.map((q) => (
              <button key={q} type="button" className="ask-chip" onClick={() => place(q)}>
                {q}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
