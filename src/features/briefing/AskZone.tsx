// 질문하기 (DESIGN v0.7.1 §14.1 row 5): question box, `리서치 시작`, and briefing question chips. A chip only fills the
// box, never sends; if the box already has text, the chip is offered as a `제안:` line instead of overwriting.
// No keyword buttons (main #65). Sending waits for the AI sourcing API (AI01), so the button is disabled for now.
import { useId, useState } from 'react';

interface AskZoneProps {
  /** Chip label (`이번 주 브리핑으로 질문하기` or `'관심 급상승' 브리핑으로 질문하기`). */
  chipsLabel: string;
  questions: string[];
}

export function AskZone({ chipsLabel, questions }: AskZoneProps) {
  const fieldId = useId();
  const [draft, setDraft] = useState('');
  const [suggest, setSuggest] = useState<string | null>(null);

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
          value={draft}
          placeholder="찾고 싶은 품목이나 조건을 적어 주세요. 예: 봄에 새로 들여올 만한 과일 뭐 있어?"
          onChange={(e) => setDraft(e.target.value)}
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
          <span className="small">AI 소싱 질문은 연결 준비 중이에요.</span>
          <button type="button" className="send-btn" disabled>
            리서치 시작 ↑
          </button>
        </div>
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
