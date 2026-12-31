// ⑤ 견적 비교 보고서: 표와 복사 글이 서버 값을 그대로 쓰고, 계산이 없을 때 손해로 읽히지 않는지. 지어낸 값이에요.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { Quote } from '../../../src/features/review/flow';
import { INTERNAL_NOTE, ReportSheet, reportText, type QuoteReportData, type ReportSupplier } from '../../../src/features/review/QuoteReport';
import type { Simulation } from '../../../src/services/api/simulationTypes';

const quote = (terms: string): Quote => ({ price: 2200, terms, moq: '100kg', grade: '특', ship: '주 2회', shelf: '5일', pack: '', promoShare: '', via: '메일', on: '2026-12-30' });
const sim = (over: Record<string, unknown> = {}) =>
  ({
    status: 'available',
    na_reason: null,
    net_margin_pct: 24.7,
    profit: 555000,
    order_amount: 1100000,
    break_even_qty: 333,
    break_even_rate_pct: 66.5,
    target_margin: { purchase_price_gap: -210 },
    notes: [
      { key: 'whole', text: 'MD가 입력한 가정에 따른 계산이에요. 예측이나 추천이 아니에요.' },
      { key: 'not_included', text: '광고비·폐기 손실은 반영하지 않은 계산이에요.' },
    ],
    ...over,
  }) as unknown as Simulation;
const sup = (over: Partial<ReportSupplier> = {}): ReportSupplier => ({ id: 'a', name: '예시 A 농원', source: '견적', price: 2200, quote: quote('배송비 포함'), sim: sim(), wait: null, ...over });
const data = (suppliers: ReportSupplier[], over: Partial<QuoteReportData> = {}): QuoteReportData => ({
  itemName: '양파', unit: 'kg', date: '2026-12-31', decision: '도입', chosenId: 'a', condition: '', memo: '', target: '20', targetCost: 2410,
  inputs: [['판매가', '4,500원/kg']], suppliers, waiting: [], ...over,
});

describe('견적 비교 보고서', () => {
  it('공급사마다 서버 값과 견적 조건을 적어요', () => {
    const b = sup({ id: 'b', name: '예시 B 상회', price: 2600, sim: sim({ net_margin_pct: 15.8, target_margin: { purchase_price_gap: 190 } }) });
    const text = reportText(data([sup(), b], { memo: '설 물량', waiting: ['예시 C 농장'] }));
    expect(text).toContain('결정: 도입 · 예시 A 농원 2,200원/kg');
    expect(text).toContain('24.7% · 목표 마진 충족');
    expect(text).toContain('15.8% · 목표 마진 미달');
    expect(text).toContain('210원 낮음');
    expect(text).toContain('190원 높음');
    expect(text).toContain('의견: 설 물량');
    expect(text).toContain('회신 기다리는 곳: 예시 C 농장');
    expect(text).toContain('예측이나 추천이 아니에요');
    expect(text).toContain(INTERNAL_NOTE);
    expect(text).not.toContain('등록 단가와 지난 단가');
  });

  it('배송비 별도면 충족이라고 적지 않아요', () => {
    const text = reportText(data([sup({ quote: quote('배송비 별도') })]));
    expect(text).toContain('배송비 별도 · 마진에 미반영');
    expect(text).not.toContain('목표 마진 충족');
  });

  it('초도 물량이 비면 손해가 아니라 이유를 적어요', () => {
    const na = sim({ status: 'na', na_reason: '초도 물량 필요', net_margin_pct: null, profit: null, order_amount: null, break_even_qty: null, target_margin: null });
    const html = renderToStaticMarkup(<ReportSheet d={data([sup({ sim: na })])} />);
    expect(html).toContain('초도 물량 필요');
    expect(html).not.toContain('다 팔아도 손해');
  });

  it('팔수록 손해면 그렇게 적고, 견적이 없는 곳은 견적이 아니라고 밝혀요', () => {
    const html = renderToStaticMarkup(<ReportSheet d={data([sup({ source: '등록 단가', quote: null, sim: sim({ break_even_qty: null, break_even_rate_pct: null }) })])} />);
    expect(html).toContain('다 팔아도 손해');
    expect(html).toContain('견적 없음');
    expect(html).toContain('이번에 받은 견적이 아니에요');
  });

  it('계산에 실패한 곳은 숫자 대신 그 말을 적어요', () => {
    const text = reportText(data([sup({ sim: undefined, wait: '계산하지 못했어요' })]));
    expect(text).toContain('마진율 (목표 20%): 계산하지 못했어요');
  });
});
