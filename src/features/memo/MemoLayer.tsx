// 수정 메모 on a draft or report page (DESIGN §6 `.memo-float`, §14.6; prototype-v2 `setupMemos`/`mountBasket`):
// - drag text inside the document → `✎ 수정 메모` beside the selection → a small window with the quote and a note → 메모 담기
// - the floating basket (bottom right) lists the memos (edit, delete, 비우기), takes a memo on the whole draft/report,
//   and sends them: `메모 n개로 수정하기` → a new draft or report of the same mode (API_SPEC 0.7 §3.4).
// One basket per draft/report, kept for the tab. Not here yet: ✎ on 상품 인텔리전스·후보 비교 blocks, one basket across
// screens, and `@리포트 n` (they need the conversation API).
import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { cleanQuote, loadMemos, MAX_MEMOS, memoEntries, memoLabel, noteLimit, saveMemos, type Memo } from './memoLogic';
import './memo.css';

interface Props {
  /** The document whose text can be dragged. */
  scope: RefObject<HTMLElement | null>;
  researchId: string;
  /** `초안` or `리포트`: the words of the labels. */
  kind: string;
  onSend: (notes: string[]) => void;
  busy: boolean;
  error: string | null;
}

interface Spot {
  quote: string;
  left: number;
  top: number;
  bottom: number;
}

let seq = 0;
const newId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

export function MemoLayer({ scope, researchId, kind, onSend, busy, error }: Props) {
  const [memos, setMemos] = useState<Memo[]>(() => loadMemos(researchId));
  const [open, setOpen] = useState(false);
  const [fab, setFab] = useState<Spot | null>(null);
  const [pop, setPop] = useState<Spot | null>(null);
  const [general, setGeneral] = useState('');
  const full = memos.length >= MAX_MEMOS;
  const panelId = useId();

  useEffect(() => {
    setMemos(loadMemos(researchId));
    setFab(null);
    setPop(null);
  }, [researchId]);

  const update = useCallback(
    (f: (ms: Memo[]) => Memo[]) =>
      setMemos((ms) => {
        const next = f(ms);
        saveMemos(researchId, next);
        return next;
      }),
    [researchId],
  );

  // A selection inside the document shows ✎ 수정 메모 beside it (mouse or keyboard selection).
  useEffect(() => {
    const box = scope.current;
    if (!box) return;
    const check = () =>
      setTimeout(() => {
        const sel = window.getSelection();
        const text = sel ? sel.toString().replace(/\s+/g, ' ').trim() : '';
        if (!sel || text.length < 2 || !sel.rangeCount || !box.contains(sel.anchorNode)) {
          setFab(null);
          return;
        }
        const r = sel.getRangeAt(0).getBoundingClientRect();
        setFab({
          quote: cleanQuote(text),
          left: r.left,
          top: r.top,
          bottom: r.bottom,
        });
      }, 0);
    box.addEventListener('mouseup', check);
    box.addEventListener('keyup', check);
    const hide = () => setFab(null);
    window.addEventListener('scroll', hide, true);
    return () => {
      box.removeEventListener('mouseup', check);
      box.removeEventListener('keyup', check);
      window.removeEventListener('scroll', hide, true);
    };
  }, [scope]);

  const add = (quote: string | null, note: string) => {
    if (!note.trim() || full) return;
    update((ms) => [...ms, { id: newId(), quote, note: note.trim() }]);
  };
  const entries = memoEntries(memos);

  return (
    <>
      {fab && !pop && (
        <button
          type="button"
          className="memo-float memo-fab"
          style={{
            left: Math.min(window.innerWidth - 130, fab.left),
            top: Math.max(8, fab.top - 40),
          }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setPop(fab);
            setFab(null);
          }}
          data-testid="memo-fab"
        >
          ✎ 수정 메모
        </button>
      )}
      {pop && (
        <QuotePop
          spot={pop}
          full={full}
          onCancel={() => setPop(null)}
          onSave={(note) => {
            add(pop.quote, note);
            setPop(null);
            window.getSelection()?.removeAllRanges();
          }}
        />
      )}
      <div className={`memo-float memo-basket${open ? ' open' : ''}`}>
        {open && (
          <div className="basket-panel" id={panelId} role="region" aria-label="수정 메모">
            <div className="bp-head">
              <b>수정 메모 {memos.length}개</b>
              <span className="small muted">
                이 {kind}에 담겨요. 문장을 드래그하면 그 부분 메모를 담을 수 있어요. 최대 {MAX_MEMOS}개.
              </span>
            </div>
            <div className="bp-general">
              <label className="small" htmlFor={`${panelId}-general`}>
                {kind} 전체에 대한 메모
              </label>
              <textarea
                id={`${panelId}-general`}
                rows={2}
                maxLength={noteLimit(null)}
                value={general}
                placeholder="예: 전체적으로 상사 보고용으로 더 짧게 정리해 줘"
                onChange={(e) => setGeneral(e.target.value)}
              />
              <button
                type="button"
                className="btn sm"
                disabled={!general.trim() || full}
                onClick={() => {
                  add(null, general);
                  setGeneral('');
                }}
              >
                전체 메모 담기
              </button>
            </div>
            {full && <p className="small muted">메모는 {MAX_MEMOS}개까지 담을 수 있어요.</p>}
            {memos.length > 0 && (
              <>
                <ol className="bp-list">
                  {memos.map((m) => (
                    <li key={m.id}>
                      <span className={m.quote ? 'mq' : 'mq mq-all'}>{memoLabel(m, kind)}</span>
                      <textarea
                        rows={2}
                        aria-label="수정 방향"
                        maxLength={noteLimit(m.quote)}
                        value={m.note}
                        onChange={(e) => update((ms) => ms.map((x) => (x.id === m.id ? { ...x, note: e.target.value } : x)))}
                      />
                      <button type="button" className="link-x" onClick={() => update((ms) => ms.filter((x) => x.id !== m.id))}>
                        삭제
                      </button>
                    </li>
                  ))}
                </ol>
                <div className="bp-actions">
                  <button type="button" className="btn sm" onClick={() => update(() => [])}>
                    비우기
                  </button>
                  <button
                    type="button"
                    className="btn primary bp-send"
                    disabled={busy || entries.length === 0}
                    onClick={() => onSend(entries)}
                    data-testid="memo-send"
                  >
                    {busy ? '보내는 중이에요…' : `메모 ${entries.length}개로 수정하기`}
                  </button>
                </div>
              </>
            )}
            {error && (
              <p className="load-error" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
        <button type="button" className="basket-btn" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
          수정 메모 <b>{memos.length}</b>
        </button>
      </div>
    </>
  );
}

/** The window for one quote: the quote, a note, 취소 / 메모 담기. Esc closes it. */
function QuotePop({ spot, full, onCancel, onSave }: { spot: Spot; full: boolean; onCancel: () => void; onSave: (note: string) => void }) {
  const [note, setNote] = useState('');
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ta.current?.focus(), []);
  return (
    <div
      className="memo-float memo-pop"
      role="dialog"
      aria-label="수정 메모"
      style={{
        left: Math.max(8, Math.min(window.innerWidth - 340, spot.left)),
        top: Math.min(window.innerHeight - 230, spot.bottom + 8),
      }}
    >
      <span className="mq">“{spot.quote}”</span>
      {full ? (
        <p className="small muted">메모는 {MAX_MEMOS}개까지 담을 수 있어요. 바구니에서 하나를 지우고 다시 담아 주세요.</p>
      ) : (
        <textarea
          ref={ta}
          rows={3}
          maxLength={noteLimit(spot.quote)}
          value={note}
          placeholder="어떻게 고칠지 적어 주세요. 예: 수박은 빼고 참외로 바꿔 줘"
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onCancel();
          }}
        />
      )}
      <div className="mp-actions">
        <button type="button" className="btn sm" onClick={onCancel}>
          취소
        </button>
        <button type="button" className="btn sm primary" disabled={full || !note.trim()} onClick={() => onSave(note)}>
          메모 담기
        </button>
      </div>
    </div>
  );
}
