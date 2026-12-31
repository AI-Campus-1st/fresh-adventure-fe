// 로그인 (#202 §5): be `/v1/auth/login|logout|me`(be #44)에 붙어요. 비밀번호는 화면에 남기지 않고 서버로만 보내요.
// 원칙: 한 번 해 보는 건 열고, 반복·여러 개·연결·저장은 잠가요.
import { useEffect, useSyncExternalStore } from 'react';
import { toHash } from '../../app/router';
import { apiGet, apiPost } from '../../services/api/client';

const BACK = 'fa.login.back';
const WHY = 'fa.login.why';

export type LoginWhy = 'menu' | 'keep' | 'supplier' | 'save';
export const LOGIN_WHY: Record<LoginWhy, string> = {
  menu: '로그인하면 이런 걸 더 쓸 수 있어요. 로그인하면 보던 화면으로 바로 돌아가요.',
  // 기록 목록·즐겨찾기는 서버가 아니라 이 브라우저에 계정별로 남아요(fe #94 선진 리뷰 12/31 2번): 다른 PC에서는 안 보여요.
  keep: '로그인하면 즐겨찾기와 도입 검토 기록이 이 브라우저에 계정별로 남아요. 다음에 와도 그대로 열 수 있어요. 로그인하면 보던 화면으로 바로 돌아가요.',
  supplier: '공급사 이름과 등록가는 로그인하면 보여요. 로그인하면 보던 화면으로 바로 돌아가요.',
  save: '도입 검토 저장과 다시 검토는 로그인하면 쓸 수 있어요. 로그인하면 보던 화면으로 바로 돌아가요.',
};

/** be `/v1/auth/*` 응답의 data (be app/schemas/auth.py `LoginState`). */
export interface LoginState {
  logged_in: boolean;
  login_id: string | null;
  display_name: string | null;
}
const OUT: LoginState = { logged_in: false, login_id: null, display_name: null };

// 로그인 여부는 서버가 정해요: 쿠키(HttpOnly)는 화면에서 읽을 수 없어서 `GET /v1/auth/me`로 물어요.
// 처음 답이 오기 전에는 '로그인 안 함'으로 그려요.
let state: LoginState = OUT;
let asked = false;
const subs = new Set<() => void>();
function apply(next: LoginState) {
  const same = next.logged_in === state.logged_in && next.login_id === state.login_id && next.display_name === state.display_name;
  if (same) return;
  state = next.logged_in ? next : OUT;
  subs.forEach((f) => f());
}
function subscribe(f: () => void) {
  subs.add(f);
  return () => subs.delete(f);
}

/** 서버에 지금 로그인했는지 다시 물어요. 서버가 꺼져 있으면 그대로 둬요. */
export async function refreshLogin(): Promise<void> {
  try {
    apply((await apiGet<{ data: LoginState }>('/auth/me')).data);
  } catch {
    /* be 꺼짐: 지금 상태 유지 */
  }
}

/** 로그인 정보 (아이디·이름). 다른 탭에서 로그인·로그아웃하면 이 탭으로 돌아올 때 다시 물어요. */
export function useAccount(): LoginState {
  const s = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (!asked) {
      asked = true;
      try {
        localStorage.removeItem('fa.mock.login'); // 목업 때 남긴 표시
      } catch {
        /* blocked */
      }
      void refreshLogin();
    }
    const back = () => document.visibilityState === 'visible' && void refreshLogin();
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
  return s;
}
export const useLogin = () => useAccount().logged_in;

/**
 * 이 브라우저에 남기는 값을 계정마다 나눌 때 쓰는 저장 키예요(즐겨찾기, #202 한승님 요청 12/31).
 * 로그인하면 `{base}:{login_id}`, 로그인 전이면 `base` 그대로예요(로그인 전에 남긴 것은 로그인한 계정으로 옮기지 않아요).
 */
/**
 * 품목마다 키가 하나씩인 값(도입 검토 흐름 `fa.review.flow.{품목}`, 기록 `fa.review.records.{품목}`)을 계정마다 나눌 때 쓰는 앞부분이에요.
 * 로그인하면 `fa.review.flow@{login_id}.`, 로그인 전이면 `fa.review.flow.` 그대로예요. 앞부분으로 찾아도 서로 섞이지 않아요.
 * 로그아웃하면 앞 계정이 고른 공급사·기록이 보이지 않아요(fe #94 선진·민지 리뷰 12/31).
 */
export const accountPrefix = (base: string): string => (state.login_id ? `${base.replace(/\.$/, '')}@${state.login_id}.` : base);
export const accountKey = (base: string): string => (state.login_id ? `${base}:${state.login_id}` : base);

/** `POST /v1/auth/login`. 틀리면 401 `invalid_credentials`, 너무 자주면 429 `rate_limited`(ApiError로 던져요). */
export async function logIn(loginId: string, password: string): Promise<void> {
  apply((await apiPost<{ data: LoginState }>('/auth/login', { login_id: loginId.trim(), password })).data);
}
/** `POST /v1/auth/logout`. 서버에 닿지 않아도 화면은 로그아웃으로 바꿔요. */
export async function logOut(): Promise<void> {
  try {
    apply((await apiPost<{ data: LoginState }>('/auth/logout', {})).data);
  } catch {
    apply(OUT);
  }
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
