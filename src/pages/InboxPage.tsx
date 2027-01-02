// 받은 견적함 (캔버스 시안에 없음 · 목업): ④ 요청·견적 받기에서 '요청 보냄'으로 표시한 곳과 넣은 견적을 품목을 넘어 한곳에 모아요.
// 견적을 넣고 고치는 곳은 그대로 ④예요. 메일 본문·첨부를 읽어 채우는 기능은 없어요. 업체 메일 주소는 보여 주지 않아요.
import { Fragment, useMemo, useState } from 'react';
import { addDemoPick, demoOn, demoReply, replyText, withDemoRows } from '../dev/demoReplies';
import { PASTE_KEY, type PasteHandoff } from '../features/review/RequestStep';
import { toHash } from '../app/router';
import { PageHead } from '../components/common/PageHead';
import { EmptyScene } from '../components/common/EmptyScene';
import { goLogin, useLogin } from '../features/auth/login';
import { readInbox } from '../features/records/reviewRecords';
import { startTour, TOUR_ITEM } from '../features/tour/TourBar';
import { unitWord, won } from '../features/review/labels';
import { useApi } from '../hooks/useApi';
import { MIN_QUOTES_TO_ADOPT } from '../features/review/RecordStep';
import type { ItemsBody } from '../services/api/intelTypes';
import '../features/report/report.css';
import '../features/review/review.css';
import '../features/records/records.css';

type Filter = 'all' | 'waiting' | 'got';

export function InboxPage() {
  const loggedIn = useLogin();
  const items = useApi<ItemsBody>('/items');
  const name = (id: string) => (items.state === 'ok' ? items.body.data.find((i) => i.item_id === id)?.item_name_ko : null) ?? id;
  const rows = useMemo(() => withDemoRows(readInbox()), []);
  const [f, setF] = useState<Filter>('all');
  const [open, setOpen] = useState<string | null>(null);
  // 12/31 혜인: 시연용 예시 회신. 회신이 왔지만 아직 ④에 넣지 않은 곳은 '회신 옴 · 넣기 전'
  const replied = (r: (typeof rows)[number]) => !!r.quote || !!demoReply(r.pick.id);
  const waiting = rows.filter((r) => !replied(r)).length;
  const byItem = useMemo(() => {
    const m = new Map<string, { itemId: string; asked: number; quotes: number }>();
    for (const r of rows) {
      const g = m.get(r.itemId) ?? { itemId: r.itemId, asked: 0, quotes: 0 };
      g.asked += 1;
      if (r.quote) g.quotes += 1;
      m.set(r.itemId, g);
    }
    return [...m.values()].sort((a, b) => b.quotes - a.quotes);
  }, [rows]);
  const shown = rows.filter((r) => (f === 'all' ? true : f === 'waiting' ? !replied(r) : replied(r)));
  const demoBanner = demoOn() && (
    <div className="rv-demo" role="note">
      <strong>시연용 예시 회신이에요.</strong> 실제 공급사에서 온 메일이 아니에요. 시연 때문에 실제 업체에 메일을 보내지 않았어요. 실제 서비스는 메일함을 읽거나 회신을
      저장하지 않아요. MD가 받은 회신 글을 도입 검토 ④에 붙여 넣으면 칸을 미리 채우고, MD가 확인해 저장해요.
    </div>
  );

  const head = (
    <PageHead icon="page_facing_up.png" title="받은 견적함" description="모든 품목의 견적 요청과 회신을 한곳에서 봐요. 견적을 넣고 비교하는 건 도입 검토 ④·③에서 해요." />
  );
  if (!loggedIn) {
    return (
      <>
        {head}
        <section className="fl-box">
          <p className="ts-muted">받은 견적함은 로그인하면 볼 수 있어요. 공급사 이름과 견적 조건이 들어 있어서요.</p>
          <button type="button" className="btn primary fl-self" onClick={() => goLogin('supplier')}>
            로그인
          </button>
        </section>
      </>
    );
  }
  if (rows.length === 0) {
    return (
      <>
        {head}
        <EmptyScene>
          아직 견적을 요청한 곳이 없어요. 도입 검토 ③ 비교표에서 메일로 요청하고 [요청 보냄]을 체크하면 여기에 모여요.{' '}
          <a href={toHash('intel', TOUR_ITEM)} onClick={startTour}>
            딸기 예시로 둘러보기
          </a>
        </EmptyScene>
      </>
    );
  }
  return (
    <>
      {head}
      {demoBanner}
      {/* 1/2 혜인(12/31 멘토 8 '받은 견적함 보고하기'): 품목마다 견적이 몇 곳 모였는지. 실제 견적 2곳 이상이면 ⑤에서 비교해 보고해요. */}
      <section className="inbox-report" aria-label="품목별 보고">
        {byItem.map((g) => {
          const ok = g.quotes >= MIN_QUOTES_TO_ADOPT;
          return (
            <div key={g.itemId} className={`inbox-report__card${ok ? ' is-ok' : ''}`}>
              <div className="inbox-report__head">
                <strong>{name(g.itemId)}</strong>
                <span className="small muted">
                  요청 {g.asked}곳 · 견적 <b>{g.quotes}곳</b>
                </span>
              </div>
              {ok ? (
                <a className="btn primary btn-strong fl-sm" href={toHash('review', g.itemId, 'record')}>
                  견적 {g.quotes}곳 비교해 보고하기 ›
                </a>
              ) : (
                <p className="small inbox-report__need">견적 {MIN_QUOTES_TO_ADOPT - g.quotes}곳을 더 받으면 비교해 보고할 수 있어요.</p>
              )}
            </div>
          );
        })}
      </section>
      <div className="rv-tabs" role="tablist">
        {(
          [
            ['all', `전체 ${rows.length}`],
            ['waiting', `회신 기다림 ${waiting}`],
            ['got', `회신 옴 ${rows.length - waiting}`],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={f === k} className={f === k ? 'on' : undefined} onClick={() => setF(k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">품목 · 공급사</th>
              <th scope="col">상태</th>
              <th scope="col" className="num">
                견적 단가
              </th>
              <th scope="col">조건</th>
              <th scope="col">받은 날 · 경로</th>
              <th scope="col">
                <span className="sr-only">다음</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ itemId, pick, quote }) => {
              const u = unitWord(itemId === 'F02' ? 'count' : 'kg');
              const reply = demoReply(pick.id);
              const key = `${itemId}-${pick.id}`;
              const mail = reply ? replyText(pick.name, name(itemId), u, reply) : null;
              // 12/31 혜인: 회신이 있으면 [④에 넣기]가 그 글을 ④의 '회신 글 붙여 넣기'로 넘겨요(거기서 규칙으로 읽어 칸을 채워요).
              const goIn = () => {
                addDemoPick(itemId, pick);
                if (!mail || !reply || quote) return;
                const h: PasteHandoff = { itemId, id: pick.id, text: mail.body, on: reply.on, via: reply.via };
                try {
                  sessionStorage.setItem(PASTE_KEY, JSON.stringify(h));
                } catch {
                  /* storage blocked */
                }
              };
              return (
                <Fragment key={key}>
                  <tr className={open === key ? 'rv-open' : undefined}>
                    <td className="hist-conv">
                      <a href={toHash('review', itemId, 'request')}>{name(itemId)}</a>
                      <div className="small">
                        {pick.name}{pick.type ? ` · ${pick.type}` : ''}
                      </div>
                    </td>
                    <td>
                      {quote ? (
                        <span className="rv-pill rv-pill--adopt">견적 넣음</span>
                      ) : reply ? (
                        <span className="rv-pill rv-pill--new">회신 옴 · 넣기 전</span>
                      ) : (
                        <span className="rv-pill rv-pill--wait">회신 기다림</span>
                      )}
                    </td>
                    <td className="num">
                      {quote ? `${won(quote.price)}/${u}` : reply ? (
                        <button type="button" className="rv-linkbtn" onClick={() => setOpen(open === key ? null : key)}>
                          회신 글에서 확인 ›
                        </button>
                      ) : pick.price != null ? <span className="muted">등록 {won(pick.price)}/{u}</span> : '-'}
                    </td>
                    <td className="small">
                      {quote ? [quote.terms, quote.moq && `MOQ ${quote.moq}`, quote.grade, quote.shelf && `유통기한 ${quote.shelf}`, quote.ship].filter(Boolean).join(' · ') || '-' : '-'}
                    </td>
                    <td className="nowrap small">{quote ? `${quote.on || '-'} · ${quote.via || '-'}` : reply ? `${reply.on} · ${reply.via}` : '-'}</td>
                    <td className="nowrap">
                      <div className="rv-acts">
                      {mail && (
                        <button type="button" className="btn fl-sm" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>
                          {open === key ? '회신 접기' : '회신 보기'}
                        </button>
                      )}
                      {quote ? (
                        <a className="btn fl-sm" href={toHash('review', itemId, 'compare')}>
                          ③ 비교
                        </a>
                      ) : (
                        <a className="btn primary fl-sm" href={toHash('review', itemId, 'request')} onClick={goIn}>
                          ④에 넣기
                        </a>
                      )}
                      </div>
                    </td>
                  </tr>
                  {mail && open === key && reply && (
                    <tr className="rv-mailrow">
                      <td colSpan={6}>
                        <div className="rv-mail">
                          <span className="rv-mail__tag">시연용 예시</span>
                          <dl>
                            <div>
                              <dt>보낸 곳</dt>
                              <dd>{pick.name}</dd>
                            </div>
                            <div>
                              <dt>받은 날</dt>
                              <dd>
                                {reply.on} · {reply.via}
                              </dd>
                            </div>
                            <div>
                              <dt>제목</dt>
                              <dd>{mail.subject}</dd>
                            </div>
                          </dl>
                          <pre>{mail.body}</pre>
                        </div>
                        <p className="small muted">
                          [④에 넣기]를 누르면 이 글을 ④에 붙여 넣고 칸을 미리 채워요. 맞는지 확인하고 저장해요.{' '}
                          <a href={toHash('review', itemId, 'request')} onClick={goIn}>{quote ? '④에서 견적 고치기 ›' : '④에서 견적 넣기 ›'}</a>
                        </p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small muted">
        등록 단가는 실제 거래가가 아니에요.
      </p>
    </>
  );
}
