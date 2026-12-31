// Hash routing (J08b, 2026-12-11 decision: no router library yet; TECHSTACK lists none).
// Addresses look like `#/intel/F01`. Hash URLs need no server rewrite rules, so they work on any static host.
import { useEffect, useState } from 'react';

export type RouteName = 'ai' | 'intel' | 'compare' | 'review' | 'favorites' | 'history' | 'chat' | 'report' | 'login' | 'reviews' | 'inbox' | 'notFound';

export interface Route {
  name: RouteName;
  /**
   * Item ID for `#/intel/{itemId}` and `#/review/{itemId}`, research ID for `#/report/{researchId}`, and for
   * `#/chat/{researchId}` the conversation's first record (DESIGN v0.7.13); null when none.
   */
  itemId: string | null;
  /** 도입 검토 단계 for `#/review/{itemId}/{step}` (main #202 §1, 기획안 v5.6 §4.1); absent elsewhere. */
  step?: ReviewStep;
}

/**
 * 도입 검토 단계 (캔버스 시안): ① 목표 원가 → ② 공급사 찾기 → ③ 매입 조건 비교 → ④ 요청·견적 받기 → ⑤ 결정·기록.
 * detail(자세히 보기 = 계산 화면)과 recheck(다시 검토)는 단계 바에 없는 화면이에요.
 */
export const REVIEW_STEPS = ['target', 'suppliers', 'compare', 'request', 'record', 'detail', 'recheck'] as const;
export type ReviewStep = (typeof REVIEW_STEPS)[number];
const isStep = (s: string): s is ReviewStep => (REVIEW_STEPS as readonly string[]).includes(s);

const NAMES: ReadonlySet<string> = new Set(['ai', 'intel', 'compare', 'review', 'favorites', 'history', 'chat', 'report', 'login', 'reviews', 'inbox']);
const WITH_ITEM: ReadonlySet<string> = new Set(['intel', 'review', 'chat', 'report', 'reviews']);
// Item IDs come from the API (`item_id`, e.g. `F01`, `V08`: letters, digits, `_` or `-`); research IDs are UUIDs (be #34).
const ITEM_ID = /^[A-Za-z0-9_-]+$/;

/** Turn a location hash into a route. An empty hash is the home screen (AI 소싱). */
export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  if (path === '') return { name: 'ai', itemId: null };
  const [head = '', second, third, ...rest] = path.split('/');
  if (!NAMES.has(head) || rest.length > 0) return { name: 'notFound', itemId: null };
  // Only 도입 검토 has a third part, its step.
  if (third !== undefined && (head !== 'review' || !isStep(third))) return { name: 'notFound', itemId: null };
  if (second === undefined) return { name: head as RouteName, itemId: null };
  if (!WITH_ITEM.has(head)) return { name: 'notFound', itemId: null };
  let id: string;
  try {
    id = decodeURIComponent(second);
  } catch {
    return { name: 'notFound', itemId: null };
  }
  if (!ITEM_ID.test(id)) return { name: 'notFound', itemId: null };
  return third !== undefined ? { name: 'review', itemId: id, step: third as ReviewStep } : { name: head as RouteName, itemId: id };
}

/** Build the hash for a route, for links: `href={toHash('intel', 'F01')}`. */
export function toHash(name: Exclude<RouteName, 'notFound'>, itemId?: string | null, step?: ReviewStep): string {
  if (!itemId) return `#/${name}`;
  return `#/${name}/${encodeURIComponent(itemId)}${step && name === 'review' ? `/${step}` : ''}`;
}

/** Current route; re-renders when the hash changes (menu links, back and forward buttons). */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
