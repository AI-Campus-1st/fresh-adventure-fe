// 즐겨찾기 › 리포트 (DESIGN §13.1·§14.6): reports the MD marked with the gem, newest first. Kept in this browser
// (features/favorites, 12/23 혜인 decision A) until there is a favorites API. Rows: `대화 제목 › 리포트 n` (DESIGN §6 names
// outside the conversation; conversations grouped from GET /v1/reports like the sidebar), the report title and the
// date it was added, and the gem to take it out. The two-pane view with search (DESIGN §14.6) comes later.
import { useMemo, useState } from 'react';
import { questionHead } from '../features/memo/memoLogic';
import { SearchPill } from '../components/common/SearchPill';
import { toHash } from '../app/router';
import { EmptyScene } from '../components/common/EmptyScene';
import { PageHead } from '../components/common/PageHead';
import { GemButton } from '../features/favorites/GemButton';
import { useFavorites, type Favorite } from '../features/favorites/favorites';
import { dateTimeText } from '../features/report/reportLogic';
import { useApi } from '../hooks/useApi';
import { groupConversations, entryHolds } from '../layouts/conversations';
import type { ReportListResponse } from '../services/api/researchTypes';
import '../features/favorites/favorites.css';

export const FAV_EMPTY = '아직 즐겨찾기한 리포트가 없어요. 완성된 리포트 제목 옆의 빈 보석을 누르면 여기에 모여요.';

/** `대화 제목 › 리포트 n` for each favorite found in the list; missing ones fall back to the saved question. */
export function favoriteNames(favs: Favorite[], list: ReportListResponse | null): Map<string, { conv: string; name: string | null }> {
  const convs = list ? groupConversations(list.data.items) : [];
  const out = new Map<string, { conv: string; name: string | null }>();
  for (const f of favs) {
    const c = convs.find((x) => x.entries.some((e) => entryHolds(e, f.research_id)));
    const e = c?.entries.find((x) => entryHolds(x, f.research_id));
    out.set(f.research_id, { conv: c?.title ?? questionHead(f.question) ?? f.title, name: e?.name ?? null });
  }
  return out;
}

export function FavoriteRows({ favs, names, onToggle }: { favs: Favorite[]; names: Map<string, { conv: string; name: string | null }>; onToggle: (f: Favorite) => boolean }) {
  return (
    <ul className="fav-list" data-testid="fav-list">
      {favs.map((f) => {
        const n = names.get(f.research_id);
        return (
          <li key={f.research_id} className="fav-row">
            <a className="fav-row__main" href={toHash('report', f.research_id)}>
              <span className="fav-row__name">
                {n?.conv ?? f.title}
                {n?.name && (
                  <>
                    <span className="fv-sep" aria-hidden="true">
                      ›
                    </span>
                    {n.name}
                  </>
                )}
              </span>
              <span className="fav-row__sub">
                {f.title} · 즐겨찾기 {dateTimeText(new Date(f.at).toISOString())}
              </span>
            </a>
            <GemButton on onToggle={() => onToggle(f)} />
          </li>
        );
      })}
    </ul>
  );
}

export function FavoritesPage() {
  const favorites = useFavorites();
  const list = useApi<ReportListResponse>(favorites.list.length ? '/reports?limit=100' : null);
  const names = useMemo(() => favoriteNames(favorites.list, list.state === 'ok' ? list.body : null), [favorites.list, list]);
  const [q, setQ] = useState('');
  const t = q.trim();
  const shown = t
    ? favorites.list.filter((f) => {
        const n = names.get(f.research_id);
        return [n?.conv, n?.name, f.title, f.question].some((x) => x?.includes(t));
      })
    : favorites.list;
  return (
    <>
      <PageHead icon="package.png" title="즐겨찾기 · 리포트" description="보석을 눌러 즐겨찾기한 완성 리포트를 모아 봐요. 초안은 들어가지 않아요." />
      {favorites.list.length === 0 ? (
        <EmptyScene>{FAV_EMPTY}</EmptyScene>
      ) : (
        <>
          <SearchPill value={q} onChange={setQ} label="즐겨찾기한 리포트 찾기" placeholder="리포트 제목·질문으로 찾기" />
          {shown.length === 0 ? (
            <p className="rs-msg">찾는 리포트가 없어요.</p>
          ) : (
            <FavoriteRows favs={shown} names={names} onToggle={(f) => favorites.toggle(f)} />
          )}
        </>
      )}
    </>
  );
}
