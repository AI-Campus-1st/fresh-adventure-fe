// 12/31 혜인: 상품 인텔리전스·후보 비교의 '리포트로 정리' 카드 안쪽.
// - 화면 글을 드래그하면 ✎ 메모 → 구역 이름과 함께 담아요(DESIGN §6 수정 메모를 화면 블록에도).
// - '리포트에 꼭 넣을 것' 칩: AI에게 물어본 구역·메모를 단 구역은 처음부터 켜져 있어요.
// - 리포트에서 넘어왔으면 메모는 그 리포트 바구니로 가고 [메모 n개로 리포트 수정하기](API_SPEC §3.4, 서버 그대로).
//   아니면 [리포트 만들기]가 꼭 넣을 것과 메모를 질문 글(최대 500자)에 담아 보내요. 서버는 바꾸지 않아요.
import { useEffect, useMemo, useState } from 'react';
import { toHash } from '../../app/router';
import { startRevision, startErrorText } from '../research/startDraft';
import { findQuote, QuotePop, type Spot } from './MemoLayer';
import { ToPanel, usePanel } from '../ask/SidePanel';
import { pinHost, pinWhere } from './MemoPin';
import { cleanQuote, loadMemos, MAX_MEMOS, memoEntries, saveMemos, type Memo, touchesNoMemo } from './memoLogic';

export interface FromReport {
  id: string;
  title: string;
}
const FROM_KEY = 'fa.fromReport';
export function readFromReport(): FromReport | null {
  try {
    return JSON.parse(sessionStorage.getItem(FROM_KEY) ?? 'null') as FromReport | null;
  } catch {
    return null;
  }
}
export function setFromReport(v: FromReport | null) {
  try {
    if (v) sessionStorage.setItem(FROM_KEY, JSON.stringify(v));
    else sessionStorage.removeItem(FROM_KEY);
  } catch {
    /* storage blocked */
  }
}

export const QUESTION_MAX = 500;

/** 질문 글: 머리말 + 꼭 넣을 것 + MD 메모(들어가는 만큼). 빠진 메모 수도 돌려줘요. */
export function focusQuestion(head: string, focus: string[], entries: string[]): { q: string; dropped: number } {
  let q = head + (focus.length ? ` 특히 ${focus.join(' · ')} 중심으로 정리해 줘.` : '');
  let dropped = 0;
  entries.forEach((e, i) => {
    const part = `${i === 0 ? ' MD 메모: ' : ' / '}${e}`;
    if (dropped === 0 && q.length + part.length <= QUESTION_MAX) q += part;
    else dropped++;
  });
  return { q: q.slice(0, QUESTION_MAX), dropped };
}

let seq = 0;
const newId = () => `s${Date.now().toString(36)}${(seq++).toString(36)}`;

interface Props {
  /** '상품 인텔리전스 · 딸기' 처럼 메모 자리 앞머리. */
  screen: string;
  basketKey: string;
  /** 고를 수 있는 구역: key는 화면 구역 제목(h2 글자)과 같게. */
  sections: string[];
  /** 처음부터 켤 구역(AI에게 물어본 곳). */
  defaultOn: string[];
  /** 새 리포트 질문 머리말. */
  head: string;
  makeLabel: string;
  startReport: (q: string) => void;
  reportErr: string | null;
}

export function ReportFocus({ screen, basketKey, sections, defaultOn, head, makeLabel, startReport, reportErr }: Props) {
  const [from, setFrom] = useState<FromReport | null>(() => readFromReport());
  const key = from ? from.id : basketKey;
  const [memos, setMemos] = useState<Memo[]>(() => loadMemos(key));
  useEffect(() => setMemos(loadMemos(key)), [key]);
  const update = (f: (ms: Memo[]) => Memo[]) =>
    setMemos((ms) => {
      const next = f(ms);
      saveMemos(key, next);
      return next;
    });

  const [fab, setFab] = useState<(Spot & { sec: string }) | null>(null);
  const [pop, setPop] = useState<(Spot & { sec: string }) | null>(null);
  const full = memos.length >= MAX_MEMOS;
  // 1/2 혜인: 담으면 AI 패널이 닫혀 있어도 열어서, 담긴 게 바로 보이게 해요.
  const panel = usePanel();

  // 1/2: 블록 ✎(MemoPin) — 누르면 인용 없이 블록 자리만 담는 메모 창을 열어요.
  useEffect(() => pinHost.mount((o) => {
    setFab(null);
    setPop({ quote: '', left: o.left, top: o.top, bottom: o.bottom, sec: pinWhere(o.sec, o.label) });
  }), []);
  useEffect(() => pinHost.setWheres(memos.map((m) => m.where ?? '')), [memos]);

  // 화면 구역(.intel-sec) 안 글을 드래그하면 ✎ 메모. 다음 단계·질문 칸 글은 빼요.
  useEffect(() => {
    const check = () =>
      setTimeout(() => {
        const sel = window.getSelection();
        const text = sel ? sel.toString().replace(/\s+/g, ' ').trim() : '';
        const node = sel?.anchorNode ?? null;
        const el = node instanceof Element ? node : node?.parentElement;
        const sec = el?.closest('.intel-sec');
        // [data-no-memo] 구역(11번가 글)에 조금이라도 걸치면 메모로 담지 않아요(#194 선진 12/31 고칠 것 1번).
        const range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
        const blocked = !!range && touchesNoMemo(range, Array.from(document.querySelectorAll('[data-no-memo]')));
        if (!sel || text.length < 2 || !sel.rangeCount || !sec || blocked) {
          setFab(null);
          return;
        }
        const r = sel.getRangeAt(0).getBoundingClientRect();
        const title = sec.querySelector('h2')?.textContent?.trim() ?? '';
        setFab({ quote: cleanQuote(text), left: r.left, top: r.top, bottom: r.bottom, sec: title });
      }, 0);
    const hide = () => setFab(null);
    document.addEventListener('mouseup', check);
    document.addEventListener('keyup', check);
    window.addEventListener('scroll', hide, true);
    return () => {
      document.removeEventListener('mouseup', check);
      document.removeEventListener('keyup', check);
      window.removeEventListener('scroll', hide, true);
    };
  }, []);

  // 메모 단 글에 연한 민트 표시 (리포트 메모와 같은 방식)
  const quotesKey = memos.map((m) => m.quote ?? '').join('\u0001');
  useEffect(() => {
    const reg = (globalThis as unknown as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights;
    const HL = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    const box = document.querySelector('main') ?? document.body;
    if (!reg || !HL) return;
    const paint = () => {
      const ranges = quotesKey
        .split('\u0001')
        .filter(Boolean)
        .map((q) => findQuote(box as HTMLElement, q))
        .filter((r): r is Range => r !== null);
      if (ranges.length) reg.set('fa-memo', new HL(...ranges));
      else reg.delete('fa-memo');
    };
    const t = setTimeout(paint, 300);
    return () => {
      clearTimeout(t);
      reg.delete('fa-memo');
    };
  }, [quotesKey]);

  // 꼭 넣을 것: 기본(물어본 구역 + 메모 단 구역)에서 MD가 끄고 켠 것만 바꿔요.
  const memoSecs = useMemo(() => sections.filter((s) => memos.some((m) => m.where?.endsWith(`· ${s}`) || m.where?.includes(`· ${s} · `))), [sections, memos]);
  const [flip, setFlip] = useState<Record<string, boolean>>({});
  const isOn = (s: string) => flip[s] ?? (defaultOn.includes(s) || memoSecs.includes(s));
  const focus = sections.filter(isOn);

  const mine = memos.filter((m) => m.where?.startsWith(screen));
  const entries = memoEntries(memos);
  const { q, dropped } = focusQuestion(head, focus, memoEntries(mine));

  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const revise = () => {
    if (!from || entries.length === 0) return;
    setBusy(true);
    setErr(null);
    startRevision(from.id, entries)
      .then((id) => {
        update(() => []);
        setFromReport(null);
        window.location.hash = toHash('report', id);
      })
      .catch((e: unknown) => setErr(startErrorText(e)))
      .finally(() => setBusy(false));
  };
  const makeNew = () => {
    startReport(q);
    if (!from) update((ms) => ms.filter((m) => !m.where?.startsWith(screen)));
  };

  return (
    <div className="rf">
      {fab && !pop && (
        <button
          type="button"
          className="memo-float memo-fab"
          style={{ left: Math.min(window.innerWidth - 130, fab.left), top: Math.max(8, fab.top - 40) }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setPop(fab);
            setFab(null);
          }}
        >
          + AI 담기
        </button>
      )}
      {pop && (
        <QuotePop
          spot={pop}
          full={full}
          where={`${screen} · ${pop.sec}`}
          onCancel={() => setPop(null)}
          onSave={(note) => {
            update((ms) => [...ms, { id: newId(), quote: pop.quote || null, note: note.trim(), where: `${screen} · ${pop.sec}` }]);
            setPop(null);
            panel?.setOpen(true);
            window.getSelection()?.removeAllRanges();
          }}
        />
      )}

      {from && (
        <p className="rf-from">
          <b>‘{from.title}’</b>에서 왔어요. 여기서 단 메모는 그 리포트로 가요.{' '}
          <a href={toHash('report', from.id)}>리포트로 돌아가기</a>
          {' · '}
          <button
            type="button"
            className="as-link"
            onClick={() => {
              setFromReport(null);
              setFrom(null);
            }}
          >
            이 리포트와 끊기
          </button>
        </p>
      )}

      <div className="rf-sec">
        <span className="rf-label">리포트에 꼭 넣을 것</span>
        <div className="rf-chips">
          {sections.map((s) => (
            <button key={s} type="button" className={`rf-chip${isOn(s) ? ' on' : ''}`} aria-pressed={isOn(s)} onClick={() => setFlip({ ...flip, [s]: !isOn(s) })}>
              {isOn(s) ? '✓ ' : ''}
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* 1/2 혜인: 리포트 메모 목록은 리포트 화면처럼 오른쪽 AI 패널에 모여요. 카드에는 개수만. */}
      <p className="rf-hint">
        {mine.length ? `AI 패널에 메모 ${mine.length}개를 담았어요. ` : ''}화면 글을 드래그하거나 차트·표의 [+ AI 담기]를 누르면 오른쪽 AI 패널에 메모가 담겨요. 패널에서 한꺼번에 리포트로 보내요 · 최대 {MAX_MEMOS}개
      </p>
      {mine.length > 0 && (
      <ToPanel slot="ask">
      <div className="rf-panel" role="region" aria-label="리포트 메모">
        <span className="rf-label">
          담은 메모 {mine.length}개{from && memos.length > mine.length ? ` · 리포트에서 단 메모 ${memos.length - mine.length}개` : ''}
        </span>
          <ol className="rf-list">
            {mine.map((m) => (
              <li key={m.id}>
                <span className="rf-where">{m.where?.slice(screen.length + 3)}</span>
                {m.quote && <span className="mq">“{m.quote}”</span>}
                <span>{m.note}</span>
                <button type="button" className="memo-dock__x" aria-label="메모 지우기" title="지우기" onClick={() => update((ms) => ms.filter((x) => x.id !== m.id))}>
                  ×
                </button>
              </li>
            ))}
          </ol>
        {/* 1/2 혜인: 담은 메모는 패널에서 한꺼번에 보내요('리포트에 꼭 넣을 것'도 같이). 왼쪽 카드 버튼과 같은 일을 해요. */}
        <div className="rf-panel__acts">
          {from ? (
            <button type="button" className="btn primary sm" disabled={busy || entries.length === 0} onClick={revise}>
              {busy ? '보내는 중이에요…' : `메모 ${entries.length}개로 ‘${from.title}’ 수정하기 →`}
            </button>
          ) : (
            <button type="button" className="btn primary sm" onClick={makeNew}>
              메모 {mine.length}개로 리포트 만들기 →
            </button>
          )}
          <button type="button" className="as-link small" onClick={() => update((ms) => ms.filter((m) => !m.where?.startsWith(screen)))}>
            비우기
          </button>
        </div>
        {focus.length > 0 && !from && <p className="rf-hint">‘{focus.join(' · ')}’도 꼭 넣어 달라고 같이 보내요.</p>}
      </div>
      </ToPanel>
      )}

      <div className="rf-acts">
        {from ? (
          <>
            <button type="button" className="btn primary" disabled={busy || entries.length === 0} onClick={revise}>
              {busy ? '보내는 중이에요…' : `메모 ${entries.length}개로 ‘${from.title}’ 수정하기 →`}
            </button>
            <button type="button" className="btn" onClick={makeNew}>
              새 리포트로 만들기
            </button>
          </>
        ) : (
          <button type="button" className="btn primary" onClick={makeNew}>
            {makeLabel}
          </button>
        )}
      </div>
      {dropped > 0 && <p className="rf-hint">질문 글이 500자까지라 메모 {dropped}개는 빠져요. 메모를 줄이면 모두 들어가요.</p>}
      {(err || reportErr) && <p className="load-error">{err ?? reportErr}</p>}
      {/* 보낼 글 미리 보기는 눈에 안 띄게 — 무엇이 서버로 가는지 확인할 수 있어요. */}
      <details className="rf-peek">
        <summary>AI에게 보낼 글 보기</summary>
        <p>{from ? entries.join(' / ') || '(메모 없음)' : q}</p>
      </details>
    </div>
  );
}

