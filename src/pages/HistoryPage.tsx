// 기록 › 리포트 (12/31 혜인: '즐겨찾기 › 리포트' 자리에 전체를, 즐겨찾기는 맨 위에; DESIGN §13.1·§14.6, prototype-v2 `screenHistory`).
// The favorite reports first, then the conversations, latest change first, as a table —
// the question (opens the 대화 screen), the newest report in it, how many reports (drafts), and the latest date — with a
// search box over the questions. Conversations are grouped from GET /v1/reports (layouts/conversations.ts, the latest 100
// records) until there is a conversation API. Not here yet: 이름 바꾸기 and 삭제.
import { useMemo, useState } from 'react';
import { EmptyScene } from '../components/common/EmptyScene';
import { PageHead } from '../components/common/PageHead';
import { SearchPill } from '../components/common/SearchPill';
import { toHash } from '../app/router';
import { dateTimeText } from '../features/report/reportLogic';
import { convTitle, type Conversation, type ConvEntry } from '../layouts/conversations';
import { GemButton } from '../features/favorites/GemButton';
import { useConversations } from '../layouts/useConversations';
import '../features/intel/intel.css';
import '../features/report/report.css';
import '../features/records/records.css';
import '../features/review/review.css';
import '../features/favorites/favorites.css';
import type { ItemRecords } from '../features/records/reviewRecords';
import { DecisionPill } from './ReviewsPage';
import { pct } from '../features/review/labels';
import { useApi } from '../hooks/useApi';
import type { ReportListResponse } from '../services/api/researchTypes';
import { useFavorites } from '../features/favorites/favorites';
import { FavoriteRows, favoriteNames } from './FavoritesPage';
import { NewReportCard } from '../features/report/NewReportCard';
import { useItemName } from '../features/ask/AskNext';

/** Conversations whose question contains the search text (spaces ignored at the ends). */
export function filterConvs(convs: Conversation[], q: string): Conversation[] {
  const t = q.trim();
  return t ? convs.filter((c) => c.title.includes(t) || c.entries.some((e) => e.question?.includes(t))) : convs;
}

/** 도입 검토 한 줄 (DESIGN v0.7.16 §14.6): `[도입 검토] 품목` + 최근 버전 결과, 대화와 섞어 최근 순. */
function ReviewRow({ g, name }: { g: ItemRecords; name: string }) {
  const r = g.versions[0];
  if (!r) return null;
  return (
    <tr>
      <td className="hist-conv">
        <span className="rv-tag">도입 검토</span> <a href={toHash('reviews', r.id)}>{name}</a>
        <div className="small">
          최근 {r.version}차 <DecisionPill d={r.decision} /> · 마진율 {r.netMargin != null ? pct(r.netMargin) : '-'} ·{' '}
          {r.beRate != null ? `손익분기 소진율 ${pct(r.beRate)}` : '다 팔아도 손해'}
        </div>
      </td>
      <td className="num">검토 {g.versions.length}회</td>
      <td className="nowrap">{r.at}</td>
    </tr>
  );
}

/** 별을 달 수 있는 줄: 완성된 리포트(초안·만드는 중·AI01 답변 제외, 대화 화면과 같은 규칙). */
export const canStar = (e: ConvEntry | undefined): e is ConvEntry => !!e && e.done && !e.draft && !e.busy && e.name.startsWith('리포트');

export function HistoryTable({
  convs,
  reviews = [],
  nameOf = (id) => id,
  isFav,
  onFav,
}: {
  convs: Conversation[];
  reviews?: ItemRecords[];
  nameOf?: (id: string) => string;
  /** 12/31 혜인: 각 대화의 최근 리포트 옆 별 (없으면 별을 안 보여요). */
  isFav?: (id: string) => boolean;
  onFav?: (e: ConvEntry, conv: Conversation) => boolean;
}) {
  type Row = { at: string; key: string; conv?: Conversation; rev?: ItemRecords };
  const rows: Row[] = [
    ...convs.map((c) => ({ at: c.updated, key: c.id, conv: c })),
    ...reviews.map((g) => ({ at: g.versions[0]?.at ?? '', key: `rv-${g.itemId}`, rev: g })),
  ].sort((a, b) => (reviews.length ? b.at.localeCompare(a.at) : 0));
  return (
    <div className="table-wrap">
      <table className="data-table" data-testid="history-list">
        <thead>
          <tr>
            <th scope="col">{reviews.length ? '기록' : '대화'}</th>
            <th scope="col" className="num">
              {reviews.length ? '내용' : '리포트'}
            </th>
            <th scope="col">최근</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, conv, rev }) => {
            if (rev) return <ReviewRow key={key} g={rev} name={nameOf(rev.itemId)} />;
            const c = conv as Conversation;
            const newest = c.entries[0];
            const drafts = c.entries.filter((e) => e.draft).length;
            return (
              <tr key={c.id}>
                <td className="hist-conv">
                  {/* 1/2 혜인: 질문 글('이를 바탕으로 리포트 만들어줘')만으로는 무슨 리포트인지 몰라서, 품목이 있으면 '품목 리포트'를 제목으로, 질문은 작게 */}
                  {(() => {
                    const t = convTitle(c, nameOf);
                    return t.byItems ? (
                      <>
                        <a href={toHash('chat', c.id)}>{t.title}</a>
                        <div className="small muted hist-q">질문 “{c.title}”</div>
                      </>
                    ) : (
                      <a href={toHash('chat', c.id)}>{c.title}</a>
                    );
                  })()}
                  {newest && (
                    <div className="small">
                      최근 {newest.draft ? '[초안] ' : ''}
                      {newest.name}
                      {newest.busy ? ' · 만드는 중' : ''}
                      {isFav && onFav && canStar(newest) && (
                        <GemButton className="hist-star" on={isFav(newest.id)} onToggle={() => onFav(newest, c)} />
                      )}
                    </div>
                  )}
                </td>
                <td className="num">
                  {c.entries.length}개 (초안 {drafts})
                </td>
                <td className="nowrap">{dateTimeText(c.updated)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function HistoryPage() {
  const { convs, error } = useConversations('history');
  const [q, setQ] = useState('');
  const favorites = useFavorites();
  const itemName = useItemName();
  const list = useApi<ReportListResponse>(favorites.list.length ? '/reports?limit=100' : null);
  const names = useMemo(() => favoriteNames(favorites.list, list.state === 'ok' ? list.body : null), [favorites.list, list]);
  const head = <PageHead icon="spiral_notepad.png" title="리포트" description="AI 패널에서 시작한 대화와 리포트예요. 별을 눌러 즐겨찾기한 리포트가 맨 위에 와요." />;
  if (convs === null) {
    return (
      <>
        {head}
        <p className="muted">기록을 불러오는 중이에요.</p>
      </>
    );
  }
  if (error && convs.length === 0) {
    return (
      <>
        {head}
        <p className="load-error" role="alert">
          기록을 불러오지 못했어요. ({error})
        </p>
      </>
    );
  }
  if (convs.length === 0 && favorites.list.length === 0) {
    return (
      <>
        {head}
        {/* 1/2 혜인(멘토 피드백 5): 처음 들어오면 빈 화면 대신 이번 주 브리핑 품목으로 채운 '새 리포트 만들기' */}
        <NewReportCard />
        <EmptyScene>
          아직 리포트가 없어요. 위에서 만들거나 오른쪽 AI 패널에서 질문하면 여기에 기록돼요.
        </EmptyScene>
      </>
    );
  }
  const t = q.trim();
  const shown = filterConvs(convs, q);
  const shownFavs = t
    ? favorites.list.filter((f) => {
        const n = names.get(f.research_id);
        return [n?.conv, n?.name, f.title, f.question].some((x) => x?.includes(t));
      })
    : favorites.list;
  return (
    <>
      {head}
      <details className="nrc-wrap">
        <summary>+ 새 리포트 만들기 (이번 주 브리핑 품목으로 시작)</summary>
        <NewReportCard />
      </details>
      <SearchPill value={q} onChange={setQ} label="리포트 찾기" placeholder="질문이나 리포트 제목으로 찾기" />
      {/* 12/31 혜인(멘토 테스트): 즐겨찾기만 보던 화면 대신 전체를 보여 주고, 즐겨찾기한 리포트를 맨 위에 둬요. */}
      {shownFavs.length > 0 && (
        <section className="rv-sec" aria-label="즐겨찾기">
          <h2 className="rv-sec__title">즐겨찾기</h2>
          <FavoriteRows favs={shownFavs} names={names} onToggle={(f) => favorites.toggle(f)} />
        </section>
      )}
      <section className="rv-sec" aria-label="전체 대화">
        <h2 className="rv-sec__title">전체</h2>
        {shown.length ? (
          <HistoryTable
            convs={shown}
            nameOf={itemName}
            isFav={favorites.has}
            onFav={(e, c) => favorites.toggle({ research_id: e.id, title: e.name, question: c.title })}
          />
        ) : (
          <p className="rs-msg">{t ? '찾는 대화가 없어요.' : '아직 대화가 없어요.'}</p>
        )}
      </section>
    </>
  );
}
