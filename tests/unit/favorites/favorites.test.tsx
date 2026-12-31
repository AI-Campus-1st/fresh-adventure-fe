// 즐겨찾기 (DESIGN §6·§14.6, kept in the browser): toggling, the store, the gem, and the list names.
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { logIn, logOut } from '../../../src/features/auth/login';
import { Gem, GemButton, STAR_ON } from '../../../src/features/favorites/GemButton';
import { loadFavorites, saveFavorites, toggleFavorite, type Favorite } from '../../../src/features/favorites/favorites';
import { FAV_EMPTY, FavoriteRows, favoriteNames } from '../../../src/pages/FavoritesPage';
import type { ReportListResponse, ReportSummary } from '../../../src/services/api/researchTypes';

const fav = (id: string, at: number): Favorite => ({ research_id: id, title: `제목 ${id}`, question: '봄 과일', at });

describe('favorites store', () => {
  it('adds newest first and removes on the second press', () => {
    let list = toggleFavorite([], { research_id: 'r1', title: 't1', question: 'q' }, 1);
    list = toggleFavorite(list, { research_id: 'r2', title: 't2', question: 'q' }, 2);
    expect(list.map((f) => f.research_id)).toEqual(['r2', 'r1']);
    expect(toggleFavorite(list, { research_id: 'r1', title: 't1', question: 'q' }).map((f) => f.research_id)).toEqual(['r2']);
  });

  it('saves and loads, ignoring broken values', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    saveFavorites([fav('r1', 1)], store);
    expect(loadFavorites(store)).toEqual([fav('r1', 1)]);
    data.set('fa-favorites', '{oops');
    expect(loadFavorites(store)).toEqual([]);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('keeps each account apart (fa-favorites:{login_id}), and the logged-out list apart too', async () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    const state = (id: string | null) => ({ data: { logged_in: id !== null, login_id: id, display_name: id }, meta: {} });
    const answer = (id: string | null) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(state(id)), { status: 200 })));

    saveFavorites([fav('guest', 1)], store);
    answer('demo');
    await logIn('demo', 'pw');
    expect(loadFavorites(store)).toEqual([]);
    saveFavorites([fav('r1', 2)], store);
    expect(data.has('fa-favorites:demo')).toBe(true);

    answer('mina');
    await logIn('mina', 'pw');
    expect(loadFavorites(store)).toEqual([]);

    answer(null);
    await logOut();
    expect(loadFavorites(store)).toEqual([fav('guest', 1)]);
  });
});

describe('gem', () => {
  it('is an empty star before and a yellow star after (12/31 보석→별)', () => {
    expect(renderToStaticMarkup(<Gem on={false} />)).toContain('fill="#fff"');
    expect(renderToStaticMarkup(<Gem on />)).toContain(`fill="${STAR_ON}"`);
    const off = renderToStaticMarkup(<GemButton on={false} onToggle={() => true} />);
    expect(off).toContain('aria-pressed="false"');
    expect(off).toContain('aria-label="즐겨찾기"');
    expect(off).toContain('title="즐겨찾기에 넣기"');
    expect(renderToStaticMarkup(<GemButton on onToggle={() => false} />)).toContain('title="즐겨찾기에서 빼기"');
  });
});

describe('즐겨찾기 › 리포트 list', () => {
  const s = (id: string, mode: ReportSummary['mode'], parent: string | null, at: string): ReportSummary => ({
    research_id: id,
    mode,
    question: '봄 과일',
    item_ids: [],
    parent_research_id: parent,
    state: 'completed',
    outcome: 'answered',
    validated: true,
    created_at: at,
    updated_at: at,
  });
  const list = { data: { items: [s('d1', 'draft', null, '2026-12-23T01:00:00Z'), s('r1', 'report', 'd1', '2026-12-23T01:10:00Z')], next_cursor: null }, meta: { as_of: null, sources: [], notes: [] } } as ReportListResponse;

  it('names each report `대화 제목 › 리포트 n`, or falls back to the saved question', () => {
    const names = favoriteNames([fav('r1', 2), fav('gone', 1)], list);
    expect(names.get('r1')).toEqual({ conv: '봄 과일', name: '리포트 1' });
    expect(names.get('gone')).toEqual({ conv: '봄 과일', name: null });
  });

  it('renders rows linking to the report with the gem to take it out', () => {
    const favs = [fav('r1', Date.UTC(2026, 11, 23, 3))];
    const html = renderToStaticMarkup(<FavoriteRows favs={favs} names={favoriteNames(favs, list)} onToggle={() => false} />);
    expect(html).toContain('href="#/report/r1"');
    expect(html).toMatch(/봄 과일<span class="fv-sep" aria-hidden="true">›<\/span>리포트 1/);
    expect(html).toContain('제목 r1 · 즐겨찾기');
    expect(html).toContain('aria-pressed="true"');
    expect(FAV_EMPTY).toContain('빈 별');
  });
});
