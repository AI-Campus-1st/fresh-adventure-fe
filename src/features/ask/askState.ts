// 질문으로 연 화면의 상태 (캔버스 시안 Ask): 어떤 질문으로 왔는지, 어느 부분을 표시할지, 후보 비교로 돌아갈 수 있는지.
// 화면을 옮겨도 남게 이 탭의 sessionStorage에 둬요. 메뉴로 다른 화면에 가면 지워요(시안 menu()).
import { useEffect, useState } from 'react';
import { clearLog, pushTurn, whereNow } from './askLog';
import { toHash } from '../../app/router';
import { setCandidates } from '../compare/pending';
import { josa, type Ctx, type Focus, type Plan, type Sig } from './askPlan';

export interface AskState {
  askQ: string;
  focus: Focus | null;
  back: boolean;
  hard: boolean;
  notes: string[];
  msg: string | null;
  askOne: boolean;
  crit: Sig | null;
  /** 카드 품목부터 말해요('요즘 뜨는 품목'): 기준만 묻는 질문은 false. */
  critList: boolean;
  critQ: string;
  quoteWhy: string | null;
  /** 계절·달 질문의 짧은 답(12/31): 묻는 달과 이름. 질문 글은 critQ에 둬요. */
  season: { months: number[]; label: string; group: 'Fruit' | 'Vegetable' | null } | null;
  /** 소싱과 상관없어 보여 되물은 질문(12/31 사이드 패널). 다음 질문을 보내면 지워져요. */
  clarify: { q: string; where: string } | null;
  /** 보던 품목과 이어지지 않아 되물은 질문(12/31): 새로 보기면 `next`를 그대로, 같이 비교면 from+to를 후보 비교로. */
  switchTo: { q: string; from: string[]; to: string[]; next: Plan } | null;
  /** 1/2 혜인: 품목 없이 리포트를 바란 질문 — 바로 전에 본 품목으로 쓸지 물어요. */
  reuse: { q: string; ids: string[] } | null;
}
const EMPTY: AskState = { askQ: '', focus: null, back: false, hard: false, notes: [], msg: null, askOne: false, crit: null, critList: false, critQ: '', quoteWhy: null, season: null, clarify: null, switchTo: null, reuse: null };
const KEY = 'fa.ask';
const EVT = 'fa-ask';

export function loadAsk(): AskState {
  try {
    return { ...EMPTY, ...(JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Partial<AskState>) };
  } catch {
    return EMPTY;
  }
}
export function setAsk(patch: Partial<AskState>, reset = true) {
  const next = { ...(reset ? EMPTY : loadAsk()), ...patch };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* blocked */
  }
  window.dispatchEvent(new Event(EVT));
}
export const clearAsk = () => setAsk({});
/** AI 소싱(첫 화면)으로 다시 오면 새로 시작해요 (12/31 혜인): 질문·답을 지우고 첫 화면을 처음 상태로. */
export const HOME_RESET = 'fa-home-reset';
export function resetHome() {
  clearAsk();
  clearLog();
  window.dispatchEvent(new Event(HOME_RESET));
}

export function useAsk(): AskState {
  const [s, set] = useState(loadAsk);
  useEffect(() => {
    const on = () => set(loadAsk());
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return s;
}

/** 계획대로 화면을 열어요. 리포트는 지금처럼 AI 초안을 써요(startReport). */
export function runPlan(p: Plan, text: string, ctx: Ctx, startReport: (q: string, itemIds?: string[]) => void) {
  const cur = loadAsk();
  if ((cur.clarify || cur.switchTo || cur.reuse) && p.kind !== 'clarify' && p.kind !== 'switch' && p.kind !== 'reuse') setAsk({ clarify: null, switchTo: null, reuse: null }, false);
  switch (p.kind) {
    case 'go': {
      const askQ = p.keepAsk ? cur.askQ : text;
      if (p.ids.length === 0) {
        clearAsk();
        window.location.hash = toHash('ai');
        return;
      }
      setAsk({ askQ, focus: p.focus, back: !!p.back, hard: !!p.hard, notes: p.notes ?? [], msg: p.msg ?? null });
      if (p.ids.length === 1) {
        if (p.back) setCandidates(ctx.cur);
        window.location.hash = toHash('intel', p.ids[0]);
      } else {
        setCandidates(p.ids);
        window.location.hash = toHash('compare');
      }
      return;
    }
    case 'askOne':
      setCandidates(p.ids);
      setAsk({ askOne: true, askQ: cur.askQ, focus: cur.focus });
      return;
    case 'stayOne':
      setAsk({ askOne: false }, false);
      return;
    case 'criteria':
      setAsk({ crit: p.sig, critList: !!p.list, critQ: text });
      window.location.hash = toHash('ai');
      return;
    case 'report':
      startReport(text, p.ids);
      return;
    case 'season':
      setAsk({ season: { months: p.months, label: p.label, group: p.group }, critQ: text });
      window.location.hash = toHash('ai');
      return;
    case 'quote':
      setAsk({ quoteWhy: p.why });
      window.location.hash = toHash('review', p.id, 'target');
      return;
    case 'msg':
      setAsk({ msg: p.msg }, false);
      return;
    case 'switch':
      // 보던 화면은 그대로 두고 되묻기만 해요. 앞 답은 이전 대화로 넘어가요.
      setAsk({ switchTo: { q: text, from: p.from, to: p.to, next: p.next }, clarify: null, askQ: '', crit: null, critQ: '', season: null, hard: false, notes: [], msg: null }, false);
      return;
    case 'clarify':
      // 앞 답은 이전 대화로 넘기고(화면 답을 지움) 되묻는 말만 패널에 보여요. 보고 있던 화면·품목은 그대로.
      setAsk({ clarify: { q: text, where: whereNow() }, switchTo: null, askQ: '', crit: null, critQ: '', season: null, hard: false, notes: [], msg: null }, false);
      return;
    case 'reuse':
      setAsk({ reuse: { q: text, ids: p.ids }, clarify: null, switchTo: null, askQ: '', crit: null, critQ: '', season: null, hard: false, notes: [], msg: null }, false);
      return;
    case 'focus':
      // 12/31 사이드 패널: 이어 묻기도 대화에 한 줄씩 남게 새 질문으로 (앞 답은 이전 대화로 넘어가요).
      setAsk({ focus: p.focus, askQ: text, msg: null }, false);
      return;
  }
}

/**
 * 끊긴 질문에 답해요 (12/31 혜인). 'new': 이전 대화는 남기고 '여기부터 ○○를 새로 봐요' 구분선을 넣은 뒤 원래 계획대로 옮겨요.
 * 'both': 보던 품목과 새 품목을 후보 비교에 나란히(최대 4개). 대화는 구분선 없이 이어져요.
 */
export function answerSwitch(choice: 'new' | 'both', ctx: Ctx, startReport: (q: string, itemIds?: string[]) => void) {
  const sw = loadAsk().switchTo;
  if (!sw) return;
  setAsk({ switchTo: null }, false);
  if (choice === 'new') {
    pushTurn({ id: `div-${Date.now()}`, q: '', a: `여기부터 ${josa(sw.to.map(ctx.name).join('·'), '을', '를')} 새로 봐요`, where: whereNow(), kind: 'divider' });
    runPlan(sw.next, sw.q, { ...ctx, cur: sw.from }, startReport);
    return;
  }
  const ids = [...sw.from, ...sw.to.filter((id) => !sw.from.includes(id))].slice(0, 4);
  runPlan({ kind: 'go', ids, focus: null, preview: '' }, sw.q, { ...ctx, cur: sw.from }, startReport);
}

/** 1/2 혜인: '바로 전에 본 품목' — 인텔·후보 비교·도입 검토에서 본 품목을 이 탭에 남겨요(메뉴를 옮겨도 남아요). */
const LAST_KEY = 'fa.ask.last';
export function saveLastItems(ids: string[]) {
  if (!ids.length) return;
  try {
    sessionStorage.setItem(LAST_KEY, JSON.stringify(ids.slice(0, 4)));
  } catch {
    /* blocked */
  }
}
export function loadLastItems(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(LAST_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** 되물은 리포트에 답해요. 'last': 바로 전에 본 품목으로, 'ai': 지금처럼 AI가 품목을 찾아요. */
export function answerReuse(choice: 'last' | 'ai', startReport: (q: string, itemIds?: string[]) => void) {
  const r = loadAsk().reuse;
  if (!r) return;
  setAsk({ reuse: null }, false);
  startReport(r.q, choice === 'last' ? r.ids : []);
}
