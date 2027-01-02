// 도입 검토 기록을 상사 보고용으로 (1/2 혜인, 12/31 멘토 '견적서 레이아웃과 비교 견적', '실제 견적 2곳 이상 비교 후 상부 보고').
// 결론 한 줄(규칙 문장, AI 아님) → 공급사 비교표. 수익성 그래프는 기록 화면이 저장된 서버 계산(r.sim)으로 그려요. 값은 저장할 때 서버 계산 그대로예요.
// 기록 뒤에 ④로 들어온 견적은 '새 견적' 줄로 같이 보여 주고, 계산은 다시 기록할 때 해요.
import type { Pick, Quote } from '../review/flow';
import { num, pct, won, wonMan } from '../review/labels';
import type { ComparedRow } from '../review/RecordStep';
import type { RecordVersion } from './reviewRecords';

const SOURCE_LABEL: Record<ComparedRow['source'], string> = { quote: '견적', listed: '등록 단가', own: '직접 입력' };

/** 예전 기록(비교 목록 없음)은 고른 공급사 한 줄로 보여 줘요. */
export function comparedOf(r: RecordVersion): ComparedRow[] {
  if (r.compared?.length) return r.compared;
  return [
    {
      id: r.supplierId,
      name: r.supplierName,
      source: r.quote ? 'quote' : 'own',
      price: r.price,
      quote: r.quote,
      netMargin: r.netMargin,
      gap: null,
      beQty: r.beQty,
      beRate: r.beRate,
      orderAmount: r.orderAmount ?? null,
      shipExtra: false,
    },
  ];
}

export const quoteCountOf = (rows: ComparedRow[]) => rows.filter((c) => c.source === 'quote').length;

const terms = (q: Quote | null) =>
  q ? [q.terms, q.moq && `MOQ ${q.moq}`, q.grade, q.shelf && `유통기한 ${q.shelf}`, q.ship].filter(Boolean).join(' · ') || '-' : '-';

/** 같은 값이 여럿이면 모두. 값이 하나뿐이면 표시하지 않아요. */
function bestIds(rows: ComparedRow[], val: (c: ComparedRow) => number | null, low: boolean): string[] {
  const has = rows.filter((c) => val(c) !== null);
  if (has.length < 2) return [];
  const best = (low ? Math.min : Math.max)(...has.map((c) => val(c) as number));
  if (has.every((c) => val(c) === best)) return [];
  return has.filter((c) => val(c) === best).map((c) => c.id);
}

/** ✦ 결론 한 줄: 결정 · 고른 공급사 · 마진율(목표) · 견적 몇 곳 중 어떤 자리인지. */
export function recordLead(r: RecordVersion, u: string): string {
  const rows = comparedOf(r);
  const k = quoteCountOf(rows);
  const head =
    r.decision === 'adopt'
      ? `${r.supplierName} ${won(r.price)}/${u}로 도입을 요청해요.`
      : r.decision === 'hold'
        ? `${r.supplierName} ${won(r.price)}/${u} 기준으로 보류했어요.`
        : `${r.supplierName} ${won(r.price)}/${u}까지 보고 포기했어요.`;
  const margin = r.netMargin != null ? ` 마진율 ${pct(r.netMargin)}${r.target ? `(목표 ${r.target}%)` : ''}` : '';
  const same = rows.length > 1 && rows.every((c) => c.price === rows[0]!.price);
  const cheapest = bestIds(rows, (c) => c.price, true).includes(r.supplierId);
  const where =
    rows.length > 1
      ? same
        ? `, 비교한 ${rows.length}곳 단가가 모두 같아요`
        : `, 비교한 ${rows.length}곳 중 ${cheapest ? '단가가 가장 낮아요' : '가장 낮은 단가는 아니에요'}`
      : '';
  const tail = margin || where ? `${margin}${where}.` : '';
  return `${head}${tail} 받은 견적은 ${k}곳이에요.`.replace(/\.\./g, '.');
}

export function ComparedTable({ r, u, newQuotes }: { r: RecordVersion; u: string; newQuotes: Array<{ pick: Pick; quote: Quote }> }) {
  const rows = comparedOf(r);
  const low = bestIds(rows, (c) => c.price, true);
  const high = bestIds(rows, (c) => c.netMargin, false);
  return (
    <div className="table-wrap">
      <table className="data-table rec-cmp">
        <thead>
          <tr>
            <th scope="col">공급사</th>
            <th scope="col" className="num">
              단가 ({u})
            </th>
            <th scope="col" className="num">
              마진율 (목표 {r.target || '-'}%)
            </th>
            <th scope="col" className="num">
              목표 원가와 차이
            </th>
            <th scope="col" className="num">
              손익분기
            </th>
            <th scope="col" className="num">
              총 매입
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className={c.id === r.supplierId ? 'is-pick' : undefined}>
              <th scope="row">
                {c.name} <span className={`fl-src ${c.source}`}>{SOURCE_LABEL[c.source]}</span>
                {c.id === r.supplierId && <span className="rec-pick">선택</span>}
                {c.quote && <div className="rec-terms">{terms(c.quote)}</div>}
              </th>
              <td className="num">
                {won(c.price)}
                {low.includes(c.id) && <span className="cmp-top">최저가</span>}
              </td>
              <td className="num">
                {c.netMargin != null ? pct(c.netMargin) : '-'}
                {high.includes(c.id) && <span className="cmp-top">1위</span>}
                {c.shipExtra && <div className="small muted">배송비 별도</div>}
              </td>
              <td className="num">{c.gap == null ? '-' : `${c.gap > 0 ? '+' : ''}${won(c.gap)}`}</td>
              <td className="num">{c.beQty != null ? `${num(c.beQty)}${u} (${pct(c.beRate ?? 0)})` : '다 팔아도 손해'}</td>
              <td className="num">{c.orderAmount != null ? wonMan(c.orderAmount) : '-'}</td>
            </tr>
          ))}
          {newQuotes.map(({ pick, quote }) => (
            <tr key={`new-${pick.id}`} className="is-new">
              <th scope="row">
                {pick.name} <span className="fl-src quote">견적 · {quote.on || '-'}</span>
                <span className="rec-new">기록 뒤 새 견적</span>
                <div className="rec-terms">{terms(quote)}</div>
              </th>
              <td className="num">{won(quote.price)}</td>
              <td className="num muted" colSpan={4}>
                다시 기록하면 계산해요
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
