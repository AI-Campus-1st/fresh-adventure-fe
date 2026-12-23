// 기록 전체 보기 (DESIGN §13.1·§14.6; prototype-v2 `screenHistory`): the conversations, latest change first, as a table —
// the question (opens the 대화 screen), the newest report in it, how many reports (drafts), and the latest date — with a
// search box over the questions. Conversations are grouped from GET /v1/reports (layouts/conversations.ts, the latest 100
// records) until there is a conversation API. Not here yet: 이름 바꾸기 and 삭제.
import { useState } from 'react';
import { EmptyScene } from '../components/common/EmptyScene';
import { PageHead } from '../components/common/PageHead';
import { toHash } from '../app/router';
import { dateTimeText } from '../features/report/reportLogic';
import type { Conversation } from '../layouts/conversations';
import { useConversations } from '../layouts/useConversations';
import '../features/intel/intel.css';
import '../features/report/report.css';

/** Conversations whose question contains the search text (spaces ignored at the ends). */
export function filterConvs(convs: Conversation[], q: string): Conversation[] {
  const t = q.trim();
  return t ? convs.filter((c) => c.title.includes(t) || c.entries.some((e) => e.question?.includes(t))) : convs;
}

export function HistoryTable({ convs }: { convs: Conversation[] }) {
  return (
    <div className="table-wrap">
      <table className="data-table" data-testid="history-list">
        <thead>
          <tr>
            <th scope="col">대화</th>
            <th scope="col" className="num">
              리포트
            </th>
            <th scope="col">최근</th>
          </tr>
        </thead>
        <tbody>
          {convs.map((c) => {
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
  const head = <PageHead icon="spiral_notepad.png" title="기록" description="AI 소싱에서 시작한 대화와 그 대화에서 만든 리포트예요." />;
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
  if (convs.length === 0) {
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
  return (
    <>
      {head}
      <label className="hist-search">
        <span className="sr-only">대화 검색</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="질문으로 찾기" />
      </label>
      {shown.length ? <HistoryTable convs={shown} /> : <p className="rs-msg">찾는 대화가 없어요.</p>}
    </>
  );
}
