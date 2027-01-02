// 기록 › 대화 (DESIGN §6 `.rep-row`, §14.6 `#chat`; prototype-v2 `screenChat`): one sourcing question and the reports made
// from it, newest first. A conversation is grouped from GET /v1/reports by `parent_research_id` (layouts/conversations.ts)
// until there is a conversation API; its address is its first record (#/chat/{research_id}). Each row: `[초안] 리포트 n`
// + tag, the question, `첫 질문` or `↳ 리포트 k에서 수정`, memos reflected, date, state, and the gem on finished reports.
// Not here yet: 이름 바꾸기 and 대화 삭제 (they need the conversation API).
import { questionHead } from '../features/memo/memoLogic';
import { toHash } from '../app/router';
import { GemButton } from '../features/favorites/GemButton';
import { useFavorites } from '../features/favorites/favorites';
import { dateTimeText } from '../features/report/reportLogic';
import { convTitle, type ConvEntry, type Conversation } from '../layouts/conversations';
import { useItemName } from '../features/ask/AskNext';
import { useConversations, useRowDetails } from '../layouts/useConversations';
import '../features/favorites/favorites.css';
import '../features/report/report.css';

type RowState = { k: 'busy' | 'draft' | 'done' | 'failed'; t: string };

/** 상태 chip of a row (prototype-v2 `stateOf`). */
export function rowState(e: ConvEntry): RowState {
  if (e.busy) return { k: 'busy', t: e.draft ? '초안 만드는 중' : '리포트 작성 중' };
  if (e.state === 'failed') return { k: 'failed', t: '끝내지 못함' };
  return e.draft ? { k: 'draft', t: '초안' } : { k: 'done', t: '생성됨' };
}

interface RowsProps {
  conv: Conversation;
  details: ReadonlyMap<string, { tag: string | null; memos: number }>;
  isFav: (id: string) => boolean;
  onFav: (e: ConvEntry, tag: string | null) => boolean;
}

export function ChatRows({ conv, details, isFav, onFav }: RowsProps) {
  return (
    <ol className="rep-rows" data-testid="chat-rows">
      {conv.entries.map((e) => {
        const st = rowState(e);
        const d = details.get(e.id);
        const canFav = st.k === 'done' && !e.draft && e.name.startsWith('리포트');
        return (
          <li key={e.id} className={`rep-row st-${st.k}${canFav ? ' has-star' : ''}`}>
            <a className="rep-link" href={toHash('report', e.id)} aria-label={`${e.draft ? '[초안] ' : ''}${e.name} 열기`}>
              <span className="rep-main">
                <span className="rep-top">
                  <b className="rep-name">
                    {e.draft ? '[초안] ' : ''}
                    {e.name}
                  </b>
                  {d?.tag && <span className="rep-sub">{d.tag}</span>}
                </span>
                {e.question && <span className="rep-q">“{questionHead(e.question)}”</span>}
                <span className="rep-meta">
                  {e.revisedFrom ? <span className="rep-thread">↳ {e.revisedFrom}에서 수정</span> : <span className="rep-thread first">첫 질문</span>}
                  {d && d.memos > 0 && <span>반영 메모 {d.memos}</span>}
                  <span>{dateTimeText(e.createdAt)}</span>
                </span>
              </span>
              <span className={`rep-state ${st.k}`}>
                {st.k === 'busy' && <span className="spin" aria-hidden="true" />}
                {st.t}
              </span>
              <span className="rep-go" aria-hidden="true">
                ›
              </span>
            </a>
            {canFav && <GemButton className="row-star" on={isFav(e.id)} onToggle={() => onFav(e, d?.tag ?? null)} />}
          </li>
        );
      })}
    </ol>
  );
}

export function ChatPage({ convId }: { convId: string | null }) {
  const { convs, error } = useConversations(`chat/${convId ?? ''}`);
  const conv = convs?.find((c) => c.id === convId || c.entries.some((e) => e.id === convId || e.merged.includes(convId ?? ''))) ?? null;
  const details = useRowDetails(conv?.entries ?? EMPTY);
  const favorites = useFavorites();
  const itemName = useItemName();

  if (convs === null) return <p className="muted">대화를 불러오는 중이에요.</p>;
  if (!conv) {
    return (
      <p className={error ? 'load-error' : 'rs-msg'} role={error ? 'alert' : undefined}>
        {error ? `대화를 불러오지 못했어요. (${error})` : '대화를 찾을 수 없어요.'} <a href={toHash('history')}>기록 전체 보기</a>
      </p>
    );
  }
  const head = convTitle(conv, itemName);
  const nDone = conv.entries.filter((e) => rowState(e).k === 'done').length;
  const nDraft = conv.entries.filter((e) => e.draft && !e.busy).length;
  return (
    <>
      <p className="crumb">
        <a href={toHash('history')}>기록</a> › <b>{head.title}</b>
      </p>
      <header className="page-head chat-head">
        <div className="page-head-main">
          <h1 className="menu-title">
            <img className="fx-ic" src="/icons/speech_balloon.png" alt="" width={30} height={30} />
            {head.title}
          </h1>
          {head.byItems && <p className="small muted chat-q">질문 “{conv.title}”</p>}
          <p className="chat-stats">
            <span>시작 {dateTimeText(conv.started)}</span>
            <span className="dotsep">·</span>
            <span>
              리포트 <b>{conv.entries.length}</b>개
            </span>
            <span className="stat-chip done">생성됨 {nDone}</span>
            <span className="stat-chip draft">초안 {nDraft}</span>
          </p>
        </div>
      </header>
      <ChatRows
        conv={conv}
        details={details}
        isFav={favorites.has}
        onFav={(e, tag) => favorites.toggle({ research_id: e.id, title: tag ?? e.name, question: conv.title })}
      />
    </>
  );
}

const EMPTY: ConvEntry[] = [];
