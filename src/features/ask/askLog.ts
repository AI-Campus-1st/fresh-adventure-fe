// 이전 대화 (12/31 혜인: 화면을 옮겨도 앞에서 묻고 받은 답을 보이게). 이 탭에만 남고(sessionStorage),
// 'AI 소싱'·로고를 누르면(resetHome) 새 대화로 비워요. 답 글은 화면에 보인 글 그대로예요.
import { useEffect, useState } from 'react';

export interface Turn {
  id: string;
  q: string;
  a: string;
  where: string;
  /** 'divider': '여기부터 ○○를 새로 봐요' 구분선 (12/31, 끊긴 질문에서 새로 보기). */
  kind?: 'divider';
}
const KEY = 'fa.ask.log';
const EVT = 'fa-ask-log';
const MAX = 20;

export function loadLog(): Turn[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as Turn[]) : [];
  } catch {
    return [];
  }
}
function save(list: Turn[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    /* blocked */
  }
  window.dispatchEvent(new Event(EVT));
}
export function pushTurn(t: Turn) {
  const list = loadLog();
  // 같은 질문의 답이 바뀌면(도입 검토 '바꿀까요?' → '바꿨어요') 마지막 것을 새 답으로 바꿔 둬요.
  const last = list[list.length - 1];
  if (last?.id === t.id && last.a === t.a) return;
  save([...list.filter((x) => x.id !== t.id), t]);
}
export const clearLog = () => save([]);

export function useAskLog(): Turn[] {
  const [l, set] = useState(loadLog);
  useEffect(() => {
    const on = () => set(loadLog());
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return l;
}

/** 지금 화면 이름 (이전 대화 꼬리표). */
export function whereNow(): string {
  const h = typeof location === 'undefined' ? '' : location.hash;
  if (h.startsWith('#/intel')) return '상품 인텔리전스';
  if (h.startsWith('#/compare')) return '후보 비교';
  if (h.startsWith('#/report') || h.startsWith('#/history') || h.startsWith('#/favorites') || h.startsWith('#/chat')) return '리포트';
  if (h.startsWith('#/reviews')) return '도입 검토 기록';
  if (h.startsWith('#/review')) return '도입 검토';
  if (h.startsWith('#/inbox')) return '받은 견적함';
  return '이번 주 브리핑';
}
