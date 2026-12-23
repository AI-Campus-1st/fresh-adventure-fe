// Hash routing (J08b, 2026-12-11 decision: no router library yet; TECHSTACK lists none).
// Addresses look like `#/intel/F01`. Hash URLs need no server rewrite rules, so they work on any static host.
import { useEffect, useState } from 'react';

export type RouteName = 'ai' | 'intel' | 'compare' | 'review' | 'favorites' | 'history' | 'chat' | 'report' | 'reviews' | 'notFound';

export interface Route {
  name: RouteName;
  /**
   * Item ID for `#/intel/{itemId}` and `#/review/{itemId}`, research ID for `#/report/{researchId}`, and for
   * `#/chat/{researchId}` the conversation's first record (DESIGN v0.7.13); null when none.
   */
  itemId: string | null;
}

const NAMES: ReadonlySet<string> = new Set(['ai', 'intel', 'compare', 'review', 'favorites', 'history', 'chat', 'report', 'reviews']);
const WITH_ITEM: ReadonlySet<string> = new Set(['intel', 'review', 'chat', 'report', 'reviews']);
// Item IDs come from the API (`item_id`, e.g. `F01`, `V08`: letters, digits, `_` or `-`); research IDs are UUIDs (be #34).
const ITEM_ID = /^[A-Za-z0-9_-]+$/;

/** Turn a location hash into a route. An empty hash is the home screen (AI 소싱). */
export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  if (path === '') return { name: 'ai', itemId: null };
  const [head = '', second, ...rest] = path.split('/');
  if (!NAMES.has(head) || rest.length > 0) return { name: 'notFound', itemId: null };
  if (second === undefined) return { name: head as RouteName, itemId: null };
  if (!WITH_ITEM.has(head)) return { name: 'notFound', itemId: null };
  let id: string;
  try {
    id = decodeURIComponent(second);
  } catch {
    return { name: 'notFound', itemId: null };
  }
  return ITEM_ID.test(id) ? { name: head as RouteName, itemId: id } : { name: 'notFound', itemId: null };
}

/** Build the hash for a route, for links: `href={toHash('intel', 'F01')}`. */
export function toHash(name: Exclude<RouteName, 'notFound'>, itemId?: string | null): string {
  return itemId ? `#/${name}/${encodeURIComponent(itemId)}` : `#/${name}`;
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
