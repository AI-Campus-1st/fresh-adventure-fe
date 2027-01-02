// 수정 메모 on a draft or report page (DESIGN §6 `.memo-float`, §14.6; prototype-v2 `setupMemos`/`mountBasket`):
// - drag text inside the document → `✎ 수정 메모` beside the selection → a small window with the quote and a note → 메모 담기
// - (12/31) the bottom pill like 이어서 물어보기 takes a memo on the whole draft/report; the box above it lists the memos (edit, delete, 비우기), takes a memo on the whole draft/report,
//   and sends them: `메모 n개로 수정하기` → a new draft or report of the same mode (API_SPEC 0.7 §3.4).
// One basket per draft/report, kept for the tab. Not here yet: ✎ on 상품 인텔리전스·후보 비교 blocks, one basket across
// screens, and `@리포트 n` (they need the conversation API).
import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { cleanQuote, loadMemos, MAX_MEMOS, memoEntries, memoLabel, noteLimit, saveMemos, type Memo } from './memoLogic';
import './memo.css';
import { ToPanel, usePanel } from '../ask/SidePanel';
import { AskNext } from '../ask/AskNext';

interface Props {
  /** The document whose text can be dragged. */
  scope: RefObject<HTMLElement | null>;
  researchId: string;
  /** `초안` or `리포트`: the words of the labels. */
  kind: string;
  onSend: (notes: string[]) => void;
  busy: boolean;
  error: string | null;
  /** 1/2 혜인: 패널에서 [질문]으로 바꿨을 때 '보고 있는 품목'(리포트 품목). */
  askCur?: string[];
}

export interface Spot {
  quote: string;
  left: number;
  top: number;
  bottom: number;
}

const TIPS = ['상사 보고용으로 더 짧게', '표로 정리해 줘', '근거를 더 자세히'];

let seq = 0;
const newId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

export function MemoLayer({ scope, researchId, kind, onSend, busy, error, askCur = [] }: Props) {
  // 1/2 혜인: 리포트 화면 패널은 [고칠 점 | 질문] 둘 다 받아요. 기본은 고칠 점.
  const [mode, setMode] = useState<'memo' | 'ask'>('memo');
  const [memos, setMemos] = useState<Memo[]>(() => loadMemos(researchId));
  const [focused, setFocused] = useState(false);
  // 메모 목록은 접어 두고, 개수 줄을 눌러 펼쳐요 (12/31 혜인: 리포트를 덜 가리게).
  const [listOpen, setListOpen] = useState(false);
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

  // 드래그해서 메모를 단 문장에 연한 민트 표시를 남겨요 (12/31 혜인). DOM을 고치지 않는 CSS Custom Highlight API라 리포트 글은 그대로예요.
  const quotesKey = [...memos.map((m) => m.quote ?? ''), pop?.quote ?? ''].join('\u0001');
  useEffect(() => {
    const box = scope.current;
    const reg = (globalThis as unknown as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights;
    const HL = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    if (!box || !reg || !HL) return;
    const paint = () => {
      const ranges = quotesKey
        .split('\u0001')
        .filter(Boolean)
        .map((q) => findQuote(box, q))
        .filter((r): r is Range => r !== null);
      if (ranges.length) reg.set('fa-memo', new HL(...ranges));
      else reg.delete('fa-memo');
    };
    paint();
    const t = setTimeout(paint, 400); // 글이 늦게 그려질 때
    return () => {
      clearTimeout(t);
      reg.delete('fa-memo');
    };
  }, [scope, quotesKey]);

  const panel = usePanel();
  const add = (quote: string | null, note: string) => {
    if (!note.trim() || full) return;
    update((ms) => [...ms, { id: newId(), quote, note: note.trim() }]);
    // 1/2 혜인: 담으면 AI 패널을 열고 [고칠 점]으로 — 담긴 게 바로 보여요.
    panel?.setOpen(true);
    setMode('memo');
  };
  const entries = memoEntries(memos);
  const addGeneral = () => {
    add(null, general);
    setGeneral('');
  };
  const showTips = focused && !general.trim() && memos.length === 0;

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
          + AI 담기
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
      {/* 12/31 혜인: 장바구니 버튼 대신 상품 인텔리전스·후보 비교와 같은 아래 고정 질문 알약. 적은 말은 '전체 메모'로 담기고,
          문장을 드래그해 단 메모와 함께 위 칸에 모였다가 'n개로 수정하기'로 보내요. */}
      {/* 1/2 혜인: 고칠 점은 오른쪽 AI 패널에서 (리포트 아래 고정 질문칸은 없앰). 드래그 메모·목록·보내기도 패널 아래 칸에 모여요. */}
      <ToPanel slot="ask">
      <div className="ai-mode" role="group" aria-label="패널에 적을 것">
        <button type="button" aria-pressed={mode === 'memo'} className={mode === 'memo' ? 'is-on' : undefined} onClick={() => setMode('memo')}>
          고칠 점{memos.length ? ` ${memos.length}` : ''}
        </button>
        <button type="button" aria-pressed={mode === 'ask'} className={mode === 'ask' ? 'is-on' : undefined} onClick={() => setMode('ask')}>
          질문
        </button>
      </div>
      {mode === 'ask' ? (
        <AskNext view="other" cur={askCur} />
      ) : (
      <div className="ask-next memo-float memo-dock">
        {(memos.length > 0 || showTips || error) && (
          <div className="ask-next__pop memo-dock__pop" id={panelId} role="region" aria-label="수정 메모">
            {error && (
              <p className="ask-next__msg" role="alert">
                {error}
              </p>
            )}
            {memos.length > 0 ? (
              <>
                <button
                  type="button"
                  className="memo-dock__toggle"
                  aria-expanded={listOpen}
                  title={listOpen ? '접기' : '펼치기'}
                  aria-controls={`${panelId}-list`}
                  onClick={() => setListOpen(!listOpen)}
                >
                  수정 메모 {memos.length}개
                  {/* 목록이 위로 열려서: 접힘 = 위 화살표, 펼침 = 아래 화살표 */}
                  <svg className="memo-dock__chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={listOpen ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'} />
                  </svg>
                </button>
                {listOpen && (
                  <ol className="memo-dock__list" id={`${panelId}-list`}>
                    {memos.map((m) => (
                      <li key={m.id}>
                        <span className={m.quote ? 'mq' : 'mq mq-all'}>{memoLabel(m, kind)}</span>
                        <span className="memo-dock__note">{m.note}</span>
                        <button
                          type="button"
                          className="memo-dock__x"
                          aria-label="메모 지우기"
                          title="지우기"
                          onClick={() => update((ms) => ms.filter((x) => x.id !== m.id))}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
                <div className="memo-dock__acts">
                  {listOpen ? (
                    <button type="button" className="as-link small" onClick={() => update(() => [])}>
                      비우기
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    className="btn primary memo-dock__send"
                    disabled={busy || entries.length === 0}
                    onClick={() => onSend(entries)}
                    data-testid="memo-send"
                  >
                    {busy ? '보내는 중이에요…' : `메모 ${entries.length}개로 ${kind} 수정하기`}
                  </button>
                </div>
              </>
            ) : (
              showTips && (
                <div className="ask-chips">
                  {TIPS.map((t) => (
                    <button key={t} type="button" className="ask-chip" onMouseDown={(e) => e.preventDefault()} onClick={() => setGeneral(t)}>
                      {t}
                    </button>
                  ))}
                </div>
              )
            )}
            {(listOpen || memos.length === 0) && (
              <p className="memo-dock__hint">문장을 드래그하면 그 부분에 메모를 달 수 있어요 · 최대 {MAX_MEMOS}개</p>
            )}
          </div>
        )}
        <div className="ask-glass">
          <svg
            className="ask-glass__ic"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 20h4L19 9l-4-4L4 16z" />
            <path d="M13.5 6.5l4 4" />
          </svg>
          <label htmlFor={`${panelId}-general`} className="sr-only">
            {kind}에서 고칠 점
          </label>
          <input
            id={`${panelId}-general`}
            value={general}
            autoComplete="off"
            maxLength={noteLimit(null)}
            disabled={full}
            placeholder={full ? `메모는 ${MAX_MEMOS}개까지예요` : `이 ${kind}에서 고칠 점을 적어 주세요`}
            onChange={(e) => setGeneral(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                addGeneral();
              }
            }}
          />
          {general.trim() && (
            <button type="button" className="ask-glass__send" onClick={addGeneral} aria-label="메모 담기" title="메모 담기">
              ↑
            </button>
          )}
        </div>
      </div>
      )}
      </ToPanel>
    </>
  );
}

/** The window for one quote: the quote, a note, 취소 / 메모 담기. Esc closes it. */
export function QuotePop({ spot, full, onCancel, onSave, where }: { spot: Spot; full: boolean; onCancel: () => void; onSave: (note: string) => void; where?: string }) {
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
      {where && <span className="small muted">{where}</span>}
      {spot.quote && <span className="mq">“{spot.quote}”</span>}
      {full ? (
        <p className="small muted">메모는 {MAX_MEMOS}개까지 담을 수 있어요. 바구니에서 하나를 지우고 다시 담아 주세요.</p>
      ) : (
        <textarea
          ref={ta}
          rows={3}
          maxLength={noteLimit(spot.quote, where)}
          value={note}
          placeholder={spot.quote ? "어떻게 고칠지 적어 주세요. 예: 수박은 빼고 참외로 바꿔 줘" : "리포트에 어떻게 넣을지 적어 주세요. 예: 이 그래프에서 비싼 달을 표로 넣어 줘"}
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
          AI 담기
        </button>
      </div>
    </div>
  );
}

/** 글 안에서 메모 인용문 자리를 찾아요 (공백은 한 칸으로, 굽은 따옴표는 곧은 것으로 맞추고, 끝의 '…'은 빼요). */
export function findQuote(box: HTMLElement, quote: string): Range | null {
  const needle = quote.replace(/…$/, '').trim();
  if (needle.length < 2) return null;
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  let flat = '';
  const map: Array<[Text, number]> = [];
  let prevSpace = false;
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const t = n.data;
    for (let i = 0; i < t.length; i++) {
      let c = t[i] ?? '';
      if (/\s/.test(c)) {
        if (prevSpace) continue;
        c = ' ';
        prevSpace = true;
      } else prevSpace = false;
      if (c === '“' || c === '”') c = '"';
      flat += c;
      map.push([n, i]);
    }
  }
  const at = flat.indexOf(needle);
  if (at < 0) return null;
  const a = map[at];
  const b = map[at + needle.length - 1];
  if (!a || !b) return null;
  const r = document.createRange();
  r.setStart(a[0], a[1]);
  r.setEnd(b[0], b[1] + 1);
  return r;
}
