// 기록 전체 보기 (DESIGN §13.1·§14.6; prototype-v2 `screenHistory`): the conversations, latest change first, as a table —
// the question (opens the 대화 screen), the newest report in it, how many reports (drafts), and the latest date — with a
// search box over the questions. Conversations are grouped from GET /v1/reports (layouts/conversations.ts, the latest 100
// records) until there is a conversation API. Not here yet: 이름 바꾸기 and 삭제.
import { useState } from 'react';
import { EmptyScene } from '../components/common/EmptyScene';
import { PageHead } from '../components/common/PageHead';
import { SearchPill } from '../components/common/SearchPill';
import { toHash } from '../app/router';
import { dateTimeText } from '../features/report/reportLogic';
import type { Conversation } from '../layouts/conversations';
import { useConversations } from '../layouts/useConversations';
import '../features/intel/intel.css';
import '../features/report/report.css';
import '../features/records/records.css';
import { readAllRecords, type ItemRecords } from '../features/records/reviewRecords';
import { DecisionPill } from './ReviewsPage';
import { pct } from '../features/review/labels';
import { useApi } from '../hooks/useApi';
import type { ItemsBody } from '../services/api/intelTypes';
import { useLogin } from '../features/auth/mockLogin';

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

export function HistoryTable({ convs, reviews = [], nameOf = (id) => id }: { convs: Conversation[]; reviews?: ItemRecords[]; nameOf?: (id: string) => string }) {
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
                  <a href={toHash('chat', c.id)}>{c.title}</a>
                  {newest && (
                    <div className="small">
                      최근 {newest.draft ? '[초안] ' : ''}
                      {newest.name}
                      {newest.busy ? ' · 만드는 중' : ''}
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
  const loggedIn = useLogin();
  const items = useApi<ItemsBody>('/items');
  const nameOf = (id: string) => (items.state === 'ok' ? items.body.data.find((i) => i.item_id === id)?.item_name_ko : null) ?? id;
  const reviews = loggedIn ? readAllRecords() : [];
  const head = <PageHead icon="spiral_notepad.png" title="기록" description="AI 소싱에서 시작한 대화와 리포트, 도입 검토에서 저장한 기록이에요." />;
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
  if (convs.length === 0 && reviews.length === 0) {
    return (
      <>
        {head}
        <EmptyScene>
          아직 대화가 없어요. <a href={toHash('ai')}>AI 소싱</a>에서 질문하면 여기에 기록돼요.
        </EmptyScene>
      </>
    );
  }
  const shown = filterConvs(convs, q);
  const shownRev = reviews.filter((g) => !q.trim() || nameOf(g.itemId).includes(q.trim()));
  return (
    <>
      {head}
      <SearchPill value={q} onChange={setQ} label="기록 찾기" placeholder={reviews.length ? '질문이나 품목으로 찾기' : '질문으로 찾기'} />
      {shown.length || shownRev.length ? (
        <HistoryTable convs={shown} reviews={shownRev} nameOf={nameOf} />
      ) : (
        <p className="rs-msg">{reviews.length ? '찾는 기록이 없어요.' : '찾는 대화가 없어요.'}</p>
      )}
    </>
  );
}
