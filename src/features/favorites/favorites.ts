// 즐겨찾기 (DESIGN §6 `.star-btn`, §13.1, §14.6; 12/23 혜인 decision A): kept in this browser (localStorage), as in
// prototype-v2, until the backend has a favorites API. Completed reports only (no drafts). Each entry keeps the report
// title and question so the list can show something even when the record is no longer in GET /v1/reports.
import { useCallback, useEffect, useState } from 'react';
import { accountKey, useAccount } from '../auth/login';

export interface Favorite {
  research_id: string;
  /** The report title (`report.title`) when it was added. */
  title: string;
  question: string | null;
  /** When it was added (ms). The list is newest first. */
  at: number;
}

const KEY = 'fa-favorites';
const EVENT = 'fa-favorites-change';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function local(): Store | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** 계정마다 따로 남겨요: 로그인하면 `fa-favorites:{login_id}`, 로그인 전이면 `fa-favorites`. */
export function loadFavorites(store: Store | null = local(), key = accountKey(KEY)): Favorite[] {
  try {
    const v = JSON.parse(store?.getItem(key) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as Favorite[]).filter((f) => f && typeof f.research_id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveFavorites(list: Favorite[], store: Store | null = local(), key = accountKey(KEY)) {
  try {
    store?.setItem(key, JSON.stringify(list));
  } catch {
    // Storage unavailable: the change lasts until the page is left.
  }
}

/** Add or remove one report; returns the new list, newest first. */
export function toggleFavorite(list: Favorite[], fav: Omit<Favorite, 'at'>, now = Date.now()): Favorite[] {
  return list.some((f) => f.research_id === fav.research_id)
    ? list.filter((f) => f.research_id !== fav.research_id)
    : [{ ...fav, at: now }, ...list];
}

/** The favorites, shared by every screen in the tab (and other tabs through the storage event). */
export function useFavorites() {
  const [list, setList] = useState<Favorite[]>(() => loadFavorites());
  const loginId = useAccount().login_id;
  useEffect(() => setList(loadFavorites()), [loginId]); // 로그인·로그아웃하면 그 계정의 목록으로
  useEffect(() => {
    const sync = () => setList(loadFavorites());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const toggle = useCallback((fav: Omit<Favorite, 'at'>) => {
    const next = toggleFavorite(loadFavorites(), fav);
    saveFavorites(next);
    setList(next);
    window.dispatchEvent(new Event(EVENT));
    return next.some((f) => f.research_id === fav.research_id);
  }, []);
  return { list, toggle, has: (id: string) => list.some((f) => f.research_id === id) };
}
