// ⑤ 견적 비교 보고서 (견적 관리 보고·공유): 비교한 공급사를 한 장에 모아 PDF로 저장(브라우저 인쇄)하거나 글로 복사해요.
// 숫자는 ③과 같은 서버 값이고 여기서 계산하지 않아요. 서버에 저장하거나 링크를 만들지 않아요(main #202: 견적은 MD 브라우저에만).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Simulation } from '../../services/api/simulationTypes';
import { SHIP_EXTRA_NOTE, shipExtra, type Quote } from './flow';
import { num, pct, won, wonMan } from './labels';

export interface ReportSupplier {
  id: string;
  name: string;
  /** 견적 · 등록 단가 · 직접 입력 · 지난 단가 */
  source: string;
  price: number;
  quote: Quote | null;
  sim: Simulation | undefined;
  /** 답이 없을 때 글: '계산 중…' 또는 '계산하지 못했어요'. */
  wait: string | null;
}

export interface QuoteReportData {
  itemName: string;
  /** 'kg' 또는 '개' */
  unit: string;
  date: string;
  decision: string;
  chosenId: string;
  condition: string;
  memo: string;
  target: string;
  targetCost: number | null;
  /** 계산에 쓴 값: [이름, 값] */
  inputs: Array<[string, string]>;
  suppliers: ReportSupplier[];
  /** 요청했지만 아직 회신이 없는 곳 */
  waiting: string[];
}

export const INTERNAL_NOTE = '내부 보고용 · 공급사 이름과 단가가 들어 있어요';
const LISTED_NOTE = '등록 단가와 지난 단가는 이번에 받은 견적이 아니에요.';
const NO_ADVICE = '계산만 나란히 놓았고, 어느 공급사가 좋은지 추천하지 않아요.';

/** 계산이 없으면 이유, 있으면 null. 물량이 비면 서버가 `na`를 줘요: '다 팔아도 손해'로 읽히지 않게 해요. */
const notReady = (r: ReportSupplier): string | null => {
  if (!r.sim) return r.wait ?? '계산 중…';
  return r.sim.status === 'na' ? (r.sim.na_reason ?? '계산하지 못했어요') : null;
};

type Row = [label: string, value: (r: ReportSupplier) => string];

/** 표와 복사 글이 같은 줄을 써요. */
export function reportRows(d: QuoteReportData): Row[] {
  const sim = (f: (s: Simulation) => string) => (r: ReportSupplier) => notReady(r) ?? f(r.sim as Simulation);
  const quote = (k: keyof Quote) => (r: ReportSupplier) => String(r.quote?.[k] || '-');
  return [
    ['단가', (r) => `${won(r.price)}/${d.unit} (${r.source})`],
    [
      `마진율 (목표 ${d.target || '-'}%)`,
      (r) =>
        sim((s) => {
          const gap = s.target_margin?.purchase_price_gap ?? null;
          const state = shipExtra(r.quote?.terms) ? SHIP_EXTRA_NOTE : gap === null ? '' : gap <= 0 ? '목표 마진 충족' : '목표 마진 미달';
          return [s.net_margin_pct === null ? '-' : pct(s.net_margin_pct), state].filter(Boolean).join(' · ');
        })(r),
    ],
    [
      '목표 원가와의 차이',
      sim((s) => {
        const gap = s.target_margin?.purchase_price_gap ?? null;
        return gap === null ? '-' : gap === 0 ? '같음' : `${won(Math.abs(gap))} ${gap > 0 ? '높음' : '낮음'}`;
      }),
    ],
    ['예상 이익 (모두 팔 때)', sim((s) => (s.profit === null ? '-' : wonMan(s.profit)))],
    ['총 매입', sim((s) => (s.order_amount === null ? '-' : wonMan(s.order_amount)))],
    ['손익분기 물량', sim((s) => (s.break_even_qty === null ? '다 팔아도 손해' : `${num(s.break_even_qty)}${d.unit} (${pct(s.break_even_rate_pct ?? 0)})`))],
    ['가격 조건', (r) => (r.quote ? r.quote.terms || '-' : '견적 없음')],
    ['MOQ', quote('moq')],
    ['등급·크기', quote('grade')],
    ['수확·출고', quote('ship')],
    ['유통기한', quote('shelf')],
    ['판촉비 분담', quote('promoShare')],
  ];
}

/** 서버 안내 문장: 계산된 곳이 있을 때만. */
const serverNotes = (d: QuoteReportData): string[] => {
  const s = d.suppliers.find((r) => notReady(r) === null)?.sim;
  return (['whole', 'not_included'] as const).map((k) => s?.notes.find((n) => n.key === k)?.text).filter((t): t is string => !!t);
};
const footNotes = (d: QuoteReportData): string[] => [
  ...serverNotes(d),
  ...(d.suppliers.some((r) => !r.quote) ? [LISTED_NOTE] : []),
  NO_ADVICE,
];

/** 메신저·메일에 붙여 넣는 글. */
export function reportText(d: QuoteReportData): string {
  const chosen = d.suppliers.find((r) => r.id === d.chosenId);
  const rows = reportRows(d);
  return [
    `[${d.itemName} 견적 비교] ${d.date}`,
    `결정: ${d.decision}${chosen ? ` · ${chosen.name} ${won(chosen.price)}/${d.unit}` : ''}`,
    d.condition !== '' && `보류 조건: ${d.condition}`,
    d.memo !== '' && `의견: ${d.memo}`,
    `목표 원가: ${d.targetCost === null ? '-' : `${won(d.targetCost)}/${d.unit} 이하`}`,
    ...d.suppliers.flatMap((r) => ['', `■ ${r.name}${r.id === d.chosenId ? ' (고른 곳)' : ''}`, ...rows.map(([k, v]) => `- ${k}: ${v(r)}`)]),
    '',
    `계산에 쓴 값: ${d.inputs.map(([k, v]) => `${k} ${v}`).join(' / ')}`,
    d.waiting.length > 0 && `회신 기다리는 곳: ${d.waiting.join(', ')}`,
    '',
    ...footNotes(d),
    INTERNAL_NOTE,
  ]
    .filter((x): x is string => typeof x === 'string')
    .join('\n');
}

/** 보고서 종이 한 장. 화면과 인쇄가 같아요. */
export function ReportSheet({ d }: { d: QuoteReportData }) {
  const chosen = d.suppliers.find((r) => r.id === d.chosenId);
  return (
    <article className="qr-sheet">
      <header className="qr-head">
        <p>{INTERNAL_NOTE}</p>
        <h1>{d.itemName} 견적 비교 보고서</h1>
        <p>{d.date} 작성</p>
      </header>

      <section>
        <h2>결정</h2>
        <p className="qr-decision">
          <b>{d.decision}</b>
          {chosen && (
            <span>
              {chosen.name} · {won(chosen.price)}/{d.unit}
            </span>
          )}
        </p>
        {d.condition && <p>보류 조건: {d.condition}</p>}
        <p className="qr-memo">MD 의견: {d.memo || '없음'}</p>
      </section>

      <section>
        <h2>공급사 비교</h2>
        <table className="qr-table">
          <thead>
            <tr>
              <th scope="col">1{d.unit} 기준</th>
              {d.suppliers.map((r) => (
                <th scope="col" key={r.id} className={r.id === d.chosenId ? 'on' : undefined}>
                  {r.name}
                  {r.id === d.chosenId && <small>고른 곳</small>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {reportRows(d).map(([k, v]) => (
              <tr key={k}>
                <th scope="row">{k}</th>
                {d.suppliers.map((r) => (
                  <td key={r.id} className={r.id === d.chosenId ? 'on' : undefined}>
                    {v(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {d.waiting.length > 0 && <p>회신 기다리는 곳: {d.waiting.join(', ')}</p>}
      </section>

      <section>
        <h2>계산에 쓴 값</h2>
        <dl className="qr-inputs">
          <div>
            <dt>목표 원가</dt>
            <dd>{d.targetCost === null ? '-' : `${won(d.targetCost)}/${d.unit} 이하`}</dd>
          </div>
          {d.inputs.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="qr-foot">
        {footNotes(d).map((t) => (
          <p key={t}>{t}</p>
        ))}
      </footer>
    </article>
  );
}

/** 미리 보기 창. body에 바로 붙여서 인쇄할 때 이 종이만 남겨요(review.css `.qr-back`). */
export function QuoteReport({ data, onClose }: { data: QuoteReportData; onClose: () => void }) {
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const first = useRef<HTMLButtonElement>(null);
  const waiting = data.suppliers.some((r) => !r.sim && r.wait === '계산 중…');
  useEffect(() => {
    first.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    // 뒤 화면은 멈추고, 'PDF로 저장'의 파일 이름이 되는 문서 제목을 보고서 이름으로 바꿔 둬요.
    const { title } = document;
    const { overflow } = document.body.style;
    document.title = `${data.itemName} 견적 비교 ${data.date}`;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', esc);
      document.title = title;
      document.body.style.overflow = overflow;
    };
    // Only on opening: `onClose` is a new function on every render of the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reportText(data));
      setCopied('ok');
    } catch {
      setCopied('fail');
    }
  };
  return createPortal(
    <div className="qr-back" role="dialog" aria-modal="true" aria-label={`${data.itemName} 견적 비교 보고서`}>
      <div className="qr-bar">
        <span aria-live="polite">
          {copied === 'ok' ? '복사했어요. 메신저나 메일에 붙여 넣어 주세요.' : copied === 'fail' ? '복사하지 못했어요.' : '인쇄 창에서 ‘PDF로 저장’을 고르면 파일로 남아요.'}
        </span>
        <button ref={first} type="button" className="btn primary" disabled={waiting} onClick={() => window.print()}>
          PDF 저장 · 인쇄
        </button>
        <button type="button" className="btn" disabled={waiting} onClick={() => void copy()}>
          글로 복사
        </button>
        <button type="button" className="btn" onClick={onClose}>
          닫기
        </button>
      </div>
      <ReportSheet d={data} />
    </div>,
    document.body,
  );
}
