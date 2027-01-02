// AI 사이드 패널 (12/31 멘토 피드백 "AI 질문을 사이드 패널로", 혜인): 모든 화면 오른쪽에 붙는 질문 칸·대화.
// 화면을 옮겨도 패널은 그대로이고, 각 화면은 자기 답과 질문 칸을 <ToPanel>로 패널 안에 그려요(내용은 화면 코드 그대로).
// 화면이 질문 칸을 주지 않으면 패널의 기본 질문 칸(AskNext 'other')이 나와요. 기본은 펼침, 접은 상태는 이 브라우저에 남아요.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAskLog, whereNow } from './askLog';
import { AskNext, useStartReport } from './AskNext';
import { AiChat, ChatTurn } from './AiChat';
import { answerReuse, answerSwitch, useAsk } from './askState';
import { useItemName } from './AskNext';
import { useRoute } from '../../app/router';
import { josa } from './askPlan';

const OPEN_KEY = 'fa.panel.open';

function loadOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) !== '0';
  } catch {
    return true;
  }
}

interface Slots {
  body: HTMLElement | null;
  foot: HTMLElement | null;
  /** 지금 패널에 답을 그리는 화면 수, 질문 칸을 주는 화면 수 */
  count: { answer: number; ask: number };
  add: (k: 'answer' | 'ask', d: 1 | -1) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  setBody: (e: HTMLElement | null) => void;
  setFoot: (e: HTMLElement | null) => void;
}
const Ctx = createContext<Slots | null>(null);

export function PanelProvider({ children }: { children: ReactNode }) {
  const [body, setBody] = useState<HTMLElement | null>(null);
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  const [count, setCount] = useState({ answer: 0, ask: 0 });
  const [open, setOpenRaw] = useState(loadOpen);
  const setOpen = useCallback((v: boolean) => {
    setOpenRaw(v);
    try {
      localStorage.setItem(OPEN_KEY, v ? '1' : '0');
    } catch {
      /* blocked */
    }
  }, []);
  // add는 늘 같은 함수여야 해요: ToPanel이 바뀐 함수를 받으면 등록을 다시 해서 끝없이 그려요.
  const add = useCallback((k: 'answer' | 'ask', d: 1 | -1) => setCount((c) => ({ ...c, [k]: c[k] + d })), []);
  const value = useMemo(() => ({ body, foot, count, add, open, setOpen, setBody, setFoot }), [body, foot, count, add, open, setOpen]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** 화면의 답(`slot="answer"`)이나 질문 칸(`slot="ask"`)을 패널 안에 그려요. 패널이 없으면(테스트 등) 그 자리에 그대로 그려요. */
export function ToPanel({ slot, children }: { slot: 'answer' | 'ask'; children: ReactNode }) {
  const c = useContext(Ctx);
  const add = c?.add;
  useEffect(() => {
    if (!add) return;
    add(slot, 1);
    return () => add(slot, -1);
  }, [add, slot]);
  if (!c) return <>{children}</>;
  const el = slot === 'answer' ? c.body : c.foot;
  return el ? createPortal(children, el) : null;
}

export function usePanel() {
  return useContext(Ctx);
}

/** 화면(주소)이 바뀔 때마다 바뀌는 수 — 닫힌 패널의 위성 애니메이션을 다시 돌려요. */
function useSpinKey() {
  const [k, setK] = useState(0);
  useEffect(() => {
    const f = () => setK((x) => x + 1);
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return k;
}

/** 패널 본체. App에서 main 오른쪽에 둬요. */
export function SidePanel() {
  const c = useContext(Ctx);
  const log = useAskLog();
  const ask = useAsk();
  const { start: startReport, err: reportErr } = useStartReport();
  const name = useItemName();
  const route = useRoute();
  // 패널 기본 질문 칸: 도입 검토면 그 품목을 '보고 있는 품목'으로 넘겨서 다른 품목 질문이면 먼저 물어요.
  const cur = route.name === 'review' && route.itemId ? [route.itemId] : [];
  // 새 답이나 대화가 생기면 패널을 맨 아래(최신)로 내려요. 글이 써지는 동안 커져도 따라가게 잠깐 뒤에 한 번 더.
  const bodyEl = c?.body ?? null;
  useEffect(() => {
    if (!bodyEl) return;
    const down = () => bodyEl.scrollTo({ top: bodyEl.scrollHeight });
    down();
    const t = setTimeout(down, 1200);
    return () => clearTimeout(t);
  }, [bodyEl, log.length, ask.askQ, ask.critQ, ask.clarify, ask.switchTo, ask.reuse, c?.count.answer]);
  if (!c) return null;
  const cl = ask.clarify;
  const sw = ask.switchTo;
  const nm = (ids: string[]) => ids.map(name).join('·');
  const { open, setOpen, count } = c;
  const spin = useSpinKey();
  return (
    <aside className={`ai-panel${open ? '' : ' is-closed'}`} aria-label="AI에게 묻기">
      {open ? (
        <div className="ai-panel__head">
          <div className="ai-panel__id">
            <span className="ai-panel__mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z" />
                <path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z" />
              </svg>
            </span>
            <div>
            <h2 className="ai-panel__title">AI에게 묻기</h2>
            <p className="ai-panel__where">{whereNow()} 화면 기준</p>
          </div>
          </div>
          <button type="button" className="ai-panel__toggle" onClick={() => setOpen(false)} aria-label="AI 패널 접기" title="접기">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        </div>
      ) : (
        // 1/2 혜인: 닫으면 오른쪽 아래 떠 있는 행성 — 화면을 옮길 때 위성이 몇 바퀴 돌고 멈춰요(계속 돌면 숫자 읽기에 거슬려서).
        <button key={spin} type="button" className="ai-orb" onClick={() => setOpen(true)} aria-label="AI 패널 펼치기" title="AI에게 묻기">
          <span className="ai-orb__planet" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z" />
              <path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z" />
            </svg>
            <span className="ai-orb__ring"><i /></span>
          </span>
          <span className="ai-orb__label">AI에게 묻기</span>
          {count.answer > 0 && <i className="ai-panel__dot" aria-label="답이 있어요" />}
        </button>
      )}
      {/* 접어도 자리(슬롯)는 남겨서 화면이 그린 답·질문 칸이 사라지지 않게 해요. */}
      <div className="ai-panel__body" ref={c.setBody} hidden={!open}>
        {/* 소싱과 상관없어 보이는 질문은 리포트를 쓰지 않고 되물어요 (12/31 혜인). 말이 안 되는 질문이라 리포트 버튼은 두지 않아요. */}
        {ask.reuse ? (
          <AiChat
            key={`r-${ask.reuse.q}`}
            q={ask.reuse.q}
            text={`어느 품목으로 리포트를 쓸까요? 바로 전에 ${josa(nm(ask.reuse.ids), '을', '를')} 봤어요. 다른 품목이면 이름을 넣어 다시 물어봐 주세요.`}
          >
            <div className="ai-switch">
              <button type="button" className="btn primary" onClick={() => answerReuse('last', startReport)}>
                {josa(nm(ask.reuse.ids), '으로', '로')} 리포트 쓰기
              </button>
              <button type="button" className="btn" onClick={() => answerReuse('ai', startReport)}>
                AI가 품목 찾기
              </button>
            </div>
          </AiChat>
        ) : sw ? (
          <AiChat
            key={`s-${sw.q}`}
            q={sw.q}
            text={`지금은 ${josa(nm(sw.from), '을', '를')} 보고 있어요. ${josa(nm(sw.to), '은', '는')} 어떻게 볼까요? 새로 보면 앞의 대화는 위에 그대로 남아요.`}
          >
            <div className="ai-switch">
              <button type="button" className="btn" onClick={() => answerSwitch('new', { view: 'other', cur: sw.from, name }, startReport)}>
                {nm(sw.to)} 새로 보기
              </button>
              <button type="button" className="btn" onClick={() => answerSwitch('both', { view: 'other', cur: sw.from, name }, startReport)}>
                {josa(nm(sw.from), '과', '와')} 같이 비교
              </button>
            </div>
          </AiChat>
        ) : cl ? (
          <AiChat
            key={`c-${cl.q}`}
            q={cl.q}
            text={`소싱과 관련된 질문인지 잘 모르겠어요. ${cl.where} 화면에서는 품목의 가격·출하 시기·공급사·마진처럼 소싱에 관한 걸 물어볼 수 있어요. 어떤 품목이 궁금하세요? 아래 예시를 눌러도 돼요.`}
          />
        ) : (
          count.answer === 0 &&
          (log.length ? (
            <div className="ai-panel__log" aria-label="이전 질문">
              {log.map((t) => (
                <ChatTurn key={t.id} turn={t} />
              ))}
            </div>
          ) : (
            <p className="ai-panel__empty">
              {route.name === 'report'
                ? '아래 [고칠 점]에 적거나 본문 문장을 드래그해 메모를 달면, 모은 메모로 리포트를 새로 만들어요. [질문]으로 바꾸면 리포트 품목에 대해 물어볼 수 있어요.'
                : '지금 보고 있는 화면에 대해 물어보세요. 품목 이름을 말하면 그 화면을 열어 드려요.'}
            </p>
          ))
        )}
        {reportErr && (
          <p className="load-error" role="alert">
            {reportErr}
          </p>
        )}
      </div>
      <div className="ai-panel__foot" ref={c.setFoot} hidden={!open}>
        {count.ask === 0 && <AskNext view="other" cur={cur} />}
      </div>
    </aside>
  );
}
