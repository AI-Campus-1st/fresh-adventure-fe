// 이어서 물어보기 (캔버스 시안 Ask `p-asknext`): 상품 인텔리전스·후보 비교 아래에 붙는 질문칸. 보내기 전에 어느 화면이
// 열릴지 한 줄로 미리 알려 줘요. 품목을 말하면 AI 없이 화면을 열고, '정리해 줘'처럼 넓은 질문만 리포트 초안을 써요.
import { useEffect, useState } from 'react';
import { AiChat } from './AiChat';
import { toHash } from '../../app/router';
import { useApi } from '../../hooks/useApi';
import { startDraft, startErrorText } from '../research/startDraft';
import type { ItemsBody } from '../../services/api/intelTypes';
import { josa, plan, SEND_LABEL, type Ctx, type View } from './askPlan';
import { loadLastItems, runPlan, saveLastItems, useAsk } from './askState';
import { useOpenItems } from './openItems';
import { ToPanel } from './SidePanel';

export function useItemName() {
  const items = useApi<ItemsBody>('/items');
  return (id: string) => (items.state === 'ok' ? items.body.data.find((i) => i.item_id === id)?.item_name_ko : null) ?? id;
}

export function useStartReport() {
  const [err, setErr] = useState<string | null>(null);
  const start = (q: string, itemIds: string[] = []) => {
    setErr(null);
    startDraft(q, undefined, itemIds)
      .then((id) => (window.location.hash = toHash('report', id)))
      .catch((e: unknown) => setErr(startErrorText(e)));
  };
  return { start, err };
}

export function AskNext({
  view,
  cur,
  intercept,
  chips,
}: {
  view: View;
  cur: string[];
  /** 화면이 먼저 읽는 말(도입 검토: '판매가 45,000원으로'). true면 일반 질문으로 보내지 않아요. */
  intercept?: (q: string) => boolean;
  /** 화면이 주는 예시 칩. 없으면 화면 종류에 맞는 기본 칩. */
  chips?: string[];
}) {
  const ask = useAsk();
  const name = useItemName();
  const [q, setQ] = useState('');
  const { start, err } = useStartReport();
  const { isOpen } = useOpenItems();
  const curKey = cur.join(',');
  useEffect(() => {
    if (curKey) saveLastItems(curKey.split(','));
  }, [curKey]);
  const ctx: Ctx = { view, cur, askOne: ask.askOne, focus: ask.focus, name, isOpen, last: cur.length ? undefined : loadLastItems() };
  const p = q.trim() ? plan(q.trim(), ctx) : null;
  const send = () => {
    if (q.trim() && intercept?.(q.trim())) {
      setQ('');
      return;
    }
    if (!p) return;
    runPlan(p, q.trim(), ctx, start);
    setQ('');
  };
  const n = name(cur[0] ?? '');
  const z = name(cur[cur.length - 1] ?? '');
  const sugg = chips ?? (
    view === 'intel'
      ? ['참외도 같이 봐 줘', `${n} 가격은 어때?`, `${n} 공급사는 어디 있어?`, `${n} 마진 얼마나 남아?`]
      : view === 'compare' && cur.length > 1
        ? [`${n} 자세히 보여 줘`, `${josa(z, '은', '는')} 빼 줘`, '시기는 어때?', '대파도 같이 봐 줘']
        : cur.length
          ? // 1/2: 리포트 패널 [질문]처럼 품목이 정해진 화면은 그 품목으로 예시를 보여요.
            [`${n} 가격은 어때?`, `${n} 공급사는 어디 있어?`, cur.length > 1 ? `${cur.slice(0, 3).map((id) => name(id)).join('·')} 비교해 줘` : `${n} 마진 얼마나 남아?`]
          : ['미나리·참외 비교해 줘', '딸기 언제 들여야 해?', '양파 가격은 어때?']);
  // 12/31 사이드 패널: 화면을 가리지 않으니 예시 칩은 칸이 비어 있으면 늘 보여요.
  const showChips = !q.trim();
  return (
    <div className="ask-next">
      {/* 12/31 혜인: 입력할 때 뜨던 '→ … 화면으로 가요' 안내 줄은 뺌 (첫 화면 질문 칸과 같게). */}
      {(showChips || ask.msg || err) && (
        <div className="ask-next__pop">
          {(ask.msg || err) && <p className="ask-next__msg">{ask.msg ?? err}</p>}
          {showChips && (
              <div className="ask-chips">
                {sugg.map((t) => (
                  <button key={t} type="button" className="ask-chip" onMouseDown={(e) => e.preventDefault()} onClick={() => setQ(t)}>
                    {t}
                  </button>
                ))}
              </div>
          )}
        </div>
      )}
      <div className="ask-glass">
        <svg className="ask-glass__ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M20 11a8 8 0 1 1-3-6.2" />
          <path d="M16.5 16.5L21 21" />
          <path d="M19 2.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill="currentColor" stroke="none" />
        </svg>
        <label htmlFor="ask-next" className="sr-only">
          {cur.length ? '이어서 물어보기' : '궁금한 품목을 물어보세요'}
        </label>
        <input
          id="ask-next"
          value={q}
          autoComplete="off"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={cur.length ? '이어서 물어보기' : '궁금한 품목을 물어보세요'}
        />
        {p && (
          <button type="button" className="ask-glass__send" onClick={send} aria-label={SEND_LABEL[p.kind]} title={SEND_LABEL[p.kind]}>
            ↑
          </button>
        )}
      </div>
    </div>
  );
}

/** 질문으로 열었을 때 맨 위에 붙는 답 (12/31: AI 대화 모양, AiChat). */
// 12/31 혜인: '원하는 답이 아니면 AI 리포트로 물어보기' 링크는 뺐어요(다음 단계 리포트 칸·어려운 질문 안내가 있어요).
export function AskAnswer({ children }: { children: React.ReactNode }) {
  const ask = useAsk();
  if (!ask.askQ) return null;
  return (
    <ToPanel slot="answer">
      <AiChat key={ask.askQ} q={ask.askQ}>
        {children}
      </AiChat>
    </ToPanel>
  );
}
