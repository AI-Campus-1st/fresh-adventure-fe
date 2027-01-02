// 도입 검토 기록 (DESIGN v0.7.16 §14.6, main #186 (a)): 목록 `#/reviews`(즐겨찾기가 맨 위, 12/31), 한 건 `#/reviews/F01-v2`.
// 한 건 보기는 읽기 전용: 저장할 때의 입력값과 결과 그대로, 다시 계산하지 않아요. 목업은 이 브라우저 localStorage(⑤ 저장)만 읽어요.
import { useMemo, useState } from 'react';
import { toHash } from '../app/router';
import { PageHead } from '../components/common/PageHead';
import { SearchPill } from '../components/common/SearchPill';
import { EmptyScene } from '../components/common/EmptyScene';
import { GemButton } from '../features/favorites/GemButton';
import { goLogin, useLogin } from '../features/auth/login';
import { DECISION_LABEL, findRecord, readAllRecords, recordId, useReviewFavs, type RecordVersion } from '../features/records/reviewRecords';
import { num, pct, unitWord, won, wonMan } from '../features/review/labels';
import { loadFlowOf } from '../features/review/flow';
import { useApi } from '../hooks/useApi';
import { AiLead } from '../components/common/AiLead';
import { PdfBlock, PdfButton } from '../components/common/PdfSave';
import { CostRangeRows, UnitBar } from '../features/review/SimResult';
import { ComparedTable, comparedOf, quoteCountOf, recordLead } from '../features/records/RecordReport';
import { MIN_QUOTES_TO_ADOPT } from '../features/review/RecordStep';
import type { ItemsBody } from '../services/api/intelTypes';
import '../features/report/report.css';
import '../features/review/review.css';
import '../features/records/records.css';
import '../features/favorites/favorites.css';

const uOf = (itemId: string) => unitWord(itemId === 'F02' ? 'count' : 'kg');

function useNames() {
  const items = useApi<ItemsBody>('/items');
  return (id: string) => (items.state === 'ok' ? items.body.data.find((i) => i.item_id === id)?.item_name_ko : null) ?? id;
}

export function DecisionPill({ d }: { d: RecordVersion['decision'] }) {
  return <span className={`rv-pill rv-pill--${d}`}>{DECISION_LABEL[d]}</span>;
}

function resultLine(r: RecordVersion): string {
  const m = r.netMargin != null ? `마진율 ${pct(r.netMargin)}` : '마진율 -';
  const be = r.beRate != null ? `손익분기 소진율 ${pct(r.beRate)}` : '다 팔아도 손해';
  return `${m} · ${be}`;
}

function LoginBox() {
  return (
    <section className="fl-box">
      <p className="ts-muted">도입 검토 기록은 로그인하면 볼 수 있어요. 저장한 입력값·결과·의견이 이 브라우저에 계정별로 남아요.</p>
      <button type="button" className="btn primary fl-self" onClick={() => goLogin('keep')}>
        로그인
      </button>
    </section>
  );
}

/** 즐겨찾기한 품목을 맨 위로, 그 안과 나머지는 원래 순서(최근 순) 그대로. */
export function starredFirst<T extends { itemId: string }>(groups: T[], starred: string[]): T[] {
  return [...groups.filter((g) => starred.includes(g.itemId)), ...groups.filter((g) => !starred.includes(g.itemId))];
}

function RecordList() {
  const name = useNames();
  const favs = useReviewFavs();
  const [q, setQ] = useState('');
  const all = useMemo(() => readAllRecords(), []);
  // 12/31 혜인(멘토 테스트): 즐겨찾기만 보던 화면 대신 전체를 보여 주고, 즐겨찾기한 품목을 맨 위에 둬요.
  const groups = starredFirst(
    all.filter((g) => !q.trim() || name(g.itemId).includes(q.trim())),
    favs.list,
  );

  return (
    <>
      {all.length === 0 ? (
        <EmptyScene>
          아직 저장한 도입 검토가 없어요. <a href={toHash('review')}>도입 검토</a>의 ⑤ 결정·기록에서 저장하면 여기에 모여요.
        </EmptyScene>
      ) : (
        <>
          <SearchPill value={q} onChange={setQ} label="도입 검토 기록 찾기" placeholder="품목으로 찾기" />
          {groups.length === 0 ? (
            <p className="rs-msg">찾는 기록이 없어요.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">기록</th>
                    <th scope="col">결정한 공급사</th>
                    <th scope="col" className="num">
                      검토 횟수
                    </th>
                    <th scope="col">최근</th>
                    <th scope="col">
                      <span className="sr-only">즐겨찾기</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => {
                    const r = g.versions[0] as RecordVersion;
                    return (
                      <tr key={g.itemId}>
                        <td className="hist-conv">
                          <span className="rv-tag">도입 검토</span> <a href={toHash('reviews', r.id)}>{name(g.itemId)}</a>
                          <div className="small">
                            최근 {r.version}차 <DecisionPill d={r.decision} /> · {resultLine(r)}
                            {r.condition ? ` · 조건 "${r.condition}"` : ''}
                          </div>
                        </td>
                        <td>
                          {r.supplierName} {won(r.price)}/{uOf(g.itemId)}
                        </td>
                        <td className="num">{g.versions.length}회</td>
                        <td className="nowrap">{r.at}</td>
                        <td>
                          <GemButton on={favs.list.includes(g.itemId)} onToggle={() => favs.toggle(g.itemId)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}

function RecordOne({ id }: { id: string }) {
  const name = useNames();
  const favs = useReviewFavs();
  const found = findRecord(id);
  if (!found) {
    return (
      <section className="fl-box">
        <p className="ts-muted">이 기록을 찾을 수 없어요.</p>
        <a className="btn fl-self" href={toHash('reviews')}>
          기록 ›
        </a>
      </section>
    );
  }
  const { group, rec: r } = found;
  const flow = loadFlowOf(r.itemId);
  const u = uOf(r.itemId);
  const n = name(r.itemId);
  // 12/31 혜인: 예전 기록은 물량·상자·고정비·이익을 저장하지 않았어요 → '저장 안 됨'
  const NS = '저장 안 됨';
  const has = (v: string | undefined) => v !== undefined;
  const rows: Array<[string, string]> = [
    ['공급사 · 매입 단가', `${r.supplierName} ${won(r.price)}/${u}${r.quote ? ' (견적)' : ''}`],
    ['판매가', r.selling ? `${won(Number(r.selling))}/${u}` : '-'],
    ['목표 마진', r.target ? `${r.target}%` : '-'],
    ['초도 물량', has(r.quantity) ? (r.quantity ? `${num(Number(r.quantity))}${u}` : '-') : NS],
    ['수수료', r.commission ? `${r.commission}%` : '-'],
    [
      '배송비 · 포장비',
      `${r.shipping ? won(Number(r.shipping)) : '-'} · ${r.packaging ? won(Number(r.packaging)) : '-'} / 상자${has(r.unitsPerBox) ? (r.unitsPerBox ? ` ${r.unitsPerBox}${u}` : '') : ` (상자 단위 ${NS})`}`,
    ],
    ['고정비', has(r.fixedCost) ? (r.fixedCost ? won(Number(r.fixedCost)) : '0원') : NS],
  ];
  if (r.quote) {
    // 12/31 혜인: ④에 넣은 견적 칸을 빠짐없이 (포장·판촉비 분담·받은 날·경로도)
    const q = r.quote;
    rows.push(['견적 받은 날 · 경로', [q.on, q.via].filter(Boolean).join(' · ') || '-']);
    rows.push(['견적 조건', [q.terms && `가격 조건 ${q.terms}`, q.moq && `MOQ ${q.moq}`, q.grade && `등급·크기 ${q.grade}`, q.ship && `수확·출고 ${q.ship}`, q.shelf && `유통기한 ${q.shelf}`, q.pack && `포장·입고 ${q.pack}`].filter(Boolean).join(' · ') || '-']);
    rows.push(['판촉비 분담', q.promoShare || '-']);
  }
  const loss = (r.profit ?? 0) < 0;
  // 12/31 혜인: 이 기록(최신 차수) 뒤에 ④로 들어온 견적 — 기록은 그대로 두고 한 줄로만 알려요
  const latest = r.version === group.versions[0]?.version;
  const newQuotes = latest
    ? flow.picks.filter((p) => {
        const q = flow.quotes[p.id];
        if (!q) return false;
        if (p.id !== r.supplierId) return !r.quote && q.on >= r.at;
        return !r.quote || q.price !== r.quote.price;
      })
    : [];
  return (
    <>
      <p className="rv-crumb">
        <a href={toHash('reviews')}>기록</a> › {n} {r.version}차 도입 검토
      </p>
      <div className="rv-head">
        <h1>
          {n} <span className="rv-ver">{r.version}차 검토</span> <DecisionPill d={r.decision} />
        </h1>
        <div className="rv-head__side">
          <GemButton on={favs.list.includes(r.itemId)} onToggle={() => favs.toggle(r.itemId)} label={`${n} 관심 품목`} />
          <PdfButton />
        </div>
      </div>
      <p className="ts-muted">{r.at} 저장</p>
      {newQuotes.length > 0 && (
        <p className="rv-newq">
          <span>
            이 기록 뒤에 <b>{newQuotes.map((p) => p.name).join(' · ')}</b> 견적이 들어왔어요. 아래 비교표에 '새 견적'으로 넣었고, 이 기록의 숫자는 저장할 때 그대로예요.
          </span>
          <a className="btn primary fl-sm" href={toHash('review', r.itemId, 'record')}>
            새 견적 넣어 다시 기록하기 ({group.versions.length + 1}차) ›
          </a>
        </p>
      )}

      {/* 1/2 혜인: 상사 보고용 — 결론 한 줄, 공급사 비교표 (단가 막대는 표와 겹쳐 뺌) */}
      <AiLead>{recordLead(r, u)}</AiLead>
      <section className="rv-sec" aria-label="공급사 비교">
        <h2 className="rv-sec__title">공급사 비교</h2>
        <p className={`rec-quotes${quoteCountOf(comparedOf(r)) >= MIN_QUOTES_TO_ADOPT ? ' is-ok' : ''}`}>
          비교한 공급사 {comparedOf(r).length}곳 · 받은 견적 <b>{quoteCountOf(comparedOf(r))}곳</b>
          {!r.compared?.length && ' · 이 기록은 비교 목록을 저장하기 전에 남겨서 고른 공급사만 있어요'}
        </p>
        <ComparedTable r={r} u={u} newQuotes={newQuotes.map((p) => ({ pick: p, quote: flow.quotes[p.id]! }))} />
      </section>

      {/* 12/31 혜인: 인텔 틀 — 결과 KPI 한 줄, 입력값·의견은 소제목 구역, 안내는 아래 작은 글씨 */}
      {/* 1/2 혜인: '저장할 때의 결과' → 보고용 이름. 그래프는 저장할 때 서버 계산 그대로(r.sim) */}
      <section className="rv-sec" aria-label="수익성">
        <h2 className="rv-sec__title">
          수익성 <small className="rv-sec__sub">{r.supplierName} {won(r.price)}/{u} 기준</small>
        </h2>
        <div className="sim-kpis rv-kpis">
          <div>
            <span>마진율 (목표 {r.target || '-'}%)</span>
            <b>{r.netMargin != null ? pct(r.netMargin) : '-'}</b>
          </div>
          <div>
            <span>손익분기 (소진율)</span>
            <b>{r.beQty != null ? `${num(r.beQty)}${u}` : '-'}</b>
            <small className="rv-kpis__who">{r.beQty != null ? `소진율 ${pct(r.beRate ?? 0)}` : '이 조건으로는 다 팔아도 손해예요'}</small>
          </div>
          <div>
            <span>{loss ? '손해' : '이익'}</span>
            <b className={r.profit == null ? 'rv-ns' : loss ? 'neg' : 'pos'}>{r.profit == null ? NS : wonMan(Math.abs(r.profit))}</b>
          </div>
          <div>
            <span>총 매입</span>
            <b className={r.orderAmount == null ? 'rv-ns' : undefined}>{r.orderAmount == null ? NS : wonMan(r.orderAmount)}</b>
            {r.maxPurchase != null && <small className="rv-kpis__who">그때 목표 원가 {won(r.maxPurchase)}/{u}</small>}
          </div>
        </div>
        {r.sim ? (
          <div className="rv-graphs">
            {r.sim.unit_breakdown && <UnitBar sim={r.sim} b={r.sim.unit_breakdown} lead title="1단위로 보면" />}
            <CostRangeRows sim={r.sim} compact mineLabel="이 견적" title="매입가가 달라지면" />
          </div>
        ) : (
          <p className="ts-muted rv-graphs__none">이 기록은 그래프용 계산을 저장하기 전에 남겨서 숫자만 있어요. 다시 기록하면 그래프가 생겨요.</p>
        )}
      </section>

      <section className="rv-sec" aria-label="입력값">
        <h2 className="rv-sec__title">입력값</h2>
        <dl className="rv-dl rv-dl--flat">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd className={v.includes(NS) ? 'rv-ns' : undefined}>{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rv-sec" aria-label="MD 의견">
        <h2 className="rv-sec__title">MD 의견</h2>
        {r.condition && (
          <p className="rv-memo">
            <b>보류 조건</b> {r.condition}
          </p>
        )}
        <p className="rv-memo">{r.memo ? r.memo : <span className="muted">의견 없음</span>}</p>
      </section>

      <div className="sim-foot rv-foot">
        <p>저장할 때의 입력값과 결과예요. 지금 데이터로 다시 계산하지 않아요.</p>
        <p>넣은 값으로 한 계산이에요. 이 계산은 브리핑과 품목 순서에 반영되지 않아요.</p>
      </div>

      <PdfBlock
        className="pdf-block--end"
        what={`${n} ${r.version}차 도입 검토를 보고서로 남겨요. 결론·공급사 비교·수익성 그래프·입력값·의견이 들어가요.`}
      />

      <div className="rv-end">
        {group.versions.length > 1 ? (
          <p className="rv-other">
            다른 차수{' '}
            {group.versions
              .filter((v) => v.version !== r.version)
              .map((v) => (
                <a key={v.id} href={toHash('reviews', recordId(v.itemId, v.version))}>
                  {v.version}차 · {DECISION_LABEL[v.decision]}
                </a>
              ))}
          </p>
        ) : (
          <span />
        )}
        {r.decision === 'hold' && r.version === group.versions[0]?.version ? (
          <a className="btn primary" href={toHash('review', r.itemId, 'recheck')}>
            이 값으로 다시 검토 ›
          </a>
        ) : (
          <a className="btn primary" href={toHash('review', r.itemId, 'record')}>
            도입 검토로 열기 ›
          </a>
        )}
      </div>
    </>
  );
}

export function ReviewsPage({ id }: { id: string | null }) {
  const loggedIn = useLogin();
  const one = id && id !== 'starred' ? id : null; // 옛 주소 #/reviews/starred는 전체 목록으로 열려요
  return (
    <>
      {!one && (
        <PageHead
          icon="spiral_notepad.png"
          title="도입 검토 기록"
          description="도입 검토 ⑤에서 저장한 결정이에요. 품목마다 최근 검토가 한 줄, 저장할 때의 값 그대로예요. 별을 눌러 즐겨찾기한 품목이 맨 위에 와요."
        />
      )}
      {!loggedIn ? <LoginBox /> : one ? <RecordOne id={one} /> : <RecordList />}
    </>
  );
}
