// 즐겨찾기한 리포트 줄 (DESIGN §13.1·§14.6): reports the MD marked with the gem, newest first. 12/31부터 기록 › 리포트(HistoryPage) 맨 위에 보여요. Kept in this browser
// (features/favorites, 12/23 혜인 decision A) until there is a favorites API. Rows: `대화 제목 › 리포트 n` (DESIGN §6 names
// outside the conversation; conversations grouped from GET /v1/reports like the sidebar), the report title and the
// date it was added, and the gem to take it out. The two-pane view with search (DESIGN §14.6) comes later.
import { questionHead } from '../features/memo/memoLogic';
import { toHash } from '../app/router';
import { GemButton } from '../features/favorites/GemButton';
import type { Favorite } from '../features/favorites/favorites';
import { dateTimeText } from '../features/report/reportLogic';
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
