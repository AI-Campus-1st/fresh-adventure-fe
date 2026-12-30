// 로그인 (#202 §5 구두 동의, 일정·담당 미정). 목업: 서버 없이 이 브라우저에 '로그인함'만 남겨요. 비밀번호는 저장하지 않아요.
// 원칙: 한 번 해 보는 건 열고, 반복·여러 개·연결·저장은 잠가요.
import { useEffect, useState } from 'react';
import { toHash } from '../../app/router';

const KEY = 'fa.mock.login';
const BACK = 'fa.mock.loginBack';
const WHY = 'fa.mock.loginWhy';
const EVT = 'fa-login';

/** 12/31 혜인: 목업 계정 이름 (사이드바 '{이름}님'). 계정 API가 생기면 서버 값으로. */
export const ACCOUNT_NAME = 'TEST';

export type LoginWhy = 'menu' | 'keep' | 'supplier' | 'save';
export const LOGIN_WHY: Record<LoginWhy, string> = {
  menu: '로그인하면 이런 걸 더 쓸 수 있어요. 로그인하면 보던 화면으로 바로 돌아가요.',
  keep: '로그인하면 질문 기록과 즐겨찾기가 계정에 남아요. 다음에 와도 그대로 열 수 있어요. 로그인하면 보던 화면으로 바로 돌아가요.',
  supplier: '공급사 이름과 등록가는 로그인하면 보여요. 로그인하면 보던 화면으로 바로 돌아가요.',
  save: '도입 검토 저장과 다시 검토는 로그인하면 쓸 수 있어요. 로그인하면 보던 화면으로 바로 돌아가요.',
};

const read = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

export function useLogin() {
  const [on, set] = useState(read);
  useEffect(() => {
    const f = () => set(read());
    window.addEventListener(EVT, f);
    return () => window.removeEventListener(EVT, f);
  }, []);
  return on;
}
export function setLogin(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* blocked */
  }
  window.dispatchEvent(new Event(EVT));
}
/** 로그인 화면으로 가요. 로그인하면 보던 화면으로 돌아와요. */
export function goLogin(why: LoginWhy) {
  try {
    sessionStorage.setItem(BACK, window.location.hash || '#/ai');
    sessionStorage.setItem(WHY, why);
  } catch {
    /* blocked */
  }
  window.location.hash = '#/login';
}
export const loginWhy = (): LoginWhy => (sessionStorage.getItem(WHY) as LoginWhy | null) ?? 'menu';
export function backFromLogin() {
  const back = sessionStorage.getItem(BACK);
  window.location.hash = back && back !== '#/login' ? back : toHash('ai');
}
