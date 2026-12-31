// 질문으로 연 화면의 상태 (캔버스 시안 Ask): 어떤 질문으로 왔는지, 어느 부분을 표시할지, 후보 비교로 돌아갈 수 있는지.
// 화면을 옮겨도 남게 이 탭의 sessionStorage에 둬요. 메뉴로 다른 화면에 가면 지워요(시안 menu()).
import { useEffect, useState } from 'react';
import { clearLog } from './askLog';
import { toHash } from '../../app/router';
import { setCandidates } from '../compare/pending';
import type { Ctx, Focus, Plan, Sig } from './askPlan';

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
}
const EMPTY: AskState = { askQ: '', focus: null, back: false, hard: false, notes: [], msg: null, askOne: false, crit: null, critList: false, critQ: '', quoteWhy: null, season: null };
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
export function runPlan(p: Plan, text: string, ctx: Ctx, startReport: (q: string) => void) {
  const cur = loadAsk();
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
      startReport(text);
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
    case 'focus':
      setAsk({ focus: p.focus, askQ: cur.askQ || text, msg: null }, false);
      return;
  }
}
