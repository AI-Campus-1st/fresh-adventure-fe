// 도입 검토 (BS03) screen parts on POST /v1/simulations responses (fe #30, BUSINESS_ANALYTICS §5.4–§5.7).
// The base response is a real local answer (be 5597f4f, 고추 V08, P=3,000 C=2,000 Q=500 F=100,000; 2026-12-21).
// Rendered to HTML on the server (react-dom/server), like the other component tests, so no browser is needed.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ReviewMole } from '../../../src/features/review/ReviewMole';
import { pointText } from '../../../src/features/review/labels';
import { SimInputs } from '../../../src/features/review/SimInputs';
import { SimHead, SimResult } from '../../../src/features/review/SimResult';
import type { Draft } from '../../../src/features/review/useSimulation';
import type { Simulation } from '../../../src/services/api/simulationTypes';

const NOTES: Simulation['notes'] = [
  { key: 'whole', text: 'MD가 입력한 가정에 따른 계산이에요. 예측이나 추천이 아니에요.' },
  { key: 'all_sold', text: '가정한 수량을 모두 판매할 때' },
  { key: 'margin', text: '고정비 반영 전' },
  { key: 'not_included', text: '수수료·배송비·폐기 손실은 반영하지 않은 계산이에요.' },
  { key: 'break_even', text: '매입 금액과 고정비를 판매 매출로 회수하는 기준이에요.' },
  { key: 'order', text: '확정 발주량이 아니에요.' },
  { key: 'cost_range', text: '입력한 매입가를 평소 가격으로 보고, 최근 24개월 도매가 변동 폭을 적용한 참고 계산이에요.' },
];

const base: Simulation = {
  item_id: 'V08',
  item_name_ko: '고추',
  item_name_en: 'Dried red pepper',
  item_group: 'Vegetable',
  status: 'available',
  na_reason: null,
  formula_version: 'BS03-0.1',
  base_unit: 'kg',
  assumptions: {
    selling_price: { value: 3000, source: '경쟁몰 조사', checked_on: null },
    purchase_price: { value: 2000, source: 'own_estimate', checked_on: null },
    quantity: { value: 500, source: 'own_estimate', checked_on: '2026-10-01' },
    fixed_cost: { value: 100000, source: null, checked_on: null },
  },
  fixed_cost_entered: true,
  revenue: 1500000,
  order_amount: 1000000,
  profit: 400000,
  margin_pct: 33.3,
  roi_pct: 36.4,
  break_even_rate_pct: 73.3,
  break_even_qty: 367,
  break_even_qty_exact: 366.67,
  missing_inputs: [],
  review_points: [
    { id: 'P2', inputs: [] },
    { id: 'P5', inputs: [] },
    { id: 'P1', inputs: ['purchase_price', 'quantity'] },
    { id: 'P7', inputs: ['quantity'] },
  ],
  grade_checked: false,
  kamis_reference_price: 22476.2,
  kamis_reference_ym: '2026-11',
  kamis_diff_pct: -91.1,
  cost_range: {
    status: 'available',
    na_reason: null,
    low: { purchase_price: 1980, margin_pct: 34.0, break_even_qty: 364, break_even_rate_pct: 72.7 },
    high: { purchase_price: 2138, margin_pct: 28.7, break_even_qty: 390, break_even_rate_pct: 77.9 },
    caution: false,
    caution_reason: null,
  },
  units: {},
  notes: NOTES,
};

const draft: Draft = {
  selling_price: { value: '3000', source: '경쟁몰 조사', checkedOn: '' },
  purchase_price: { value: '2000', source: '내 추정', checkedOn: '' },
  quantity: { value: '500', source: '내 추정', checkedOn: '2026-10-01' },
  fixed_cost: { value: '100000', source: '견적', checkedOn: '' },
};

const inputs = (sim: Simulation | null, d: Draft = draft) =>
  renderToStaticMarkup(
    <SimInputs draft={d} onChange={() => {}} sim={sim} current errors={{}} marketNote={null} picker={null} points={null} />,
  );

describe('SimHead', () => {
  it('leads with the profit the server returned, the break-even line under it; MD 가정 계산 always shows, the whole note sits behind ⓘ', () => {
    const html = renderToStaticMarkup(<SimHead sim={base} itemName="양파" />);
    expect(html).toContain('양파 500kg을 모두 팔면');
    expect(html).toContain('400,000원</span> 남아요');
    expect(html).toContain('500kg 중 367kg을 팔면 비용을 회수해요');
    expect(html).toContain('sim-hero gain');
    expect(html).toContain('href="#fa-brightEyes"'); // 만세 두더지
    expect(html).toContain('MD 가정 계산');
    expect(html).toContain('예측이나 추천이 아니에요');
  });

  it('says 손해예요 with the loss amount and the drooping mole when the profit is negative', () => {
    const html = renderToStaticMarkup(<SimHead sim={{ ...base, profit: -250000, break_even_qty: 600 }} />);
    expect(html).toContain('250,000원</span> 손해예요');
    expect(html).toContain('비용을 회수하려면 600kg을 팔아야 해요');
    expect(html).toContain('sim-hero loss');
    expect(html).toContain('href="#fa-lossDroop"');
    expect(html).not.toContain('−250,000');
  });

  it('counts 0 profit as 남아요, not 손해', () => {
    const html = renderToStaticMarkup(<SimHead sim={{ ...base, profit: 0 }} />);
    expect(html).toContain('0원</span> 남아요');
  });

  it('uses 개 for 수박 (count base unit)', () => {
    const html = renderToStaticMarkup(<SimHead sim={{ ...base, base_unit: 'count' }} />);
    expect(html).toContain('500개 중 367개를 팔면');
  });
});

describe('SimResult', () => {
  it('shows the server amounts and ratios as returned', () => {
    const html = renderToStaticMarkup(<SimResult sim={base} />);
    for (const s of ['1,500,000원', '1,000,000원', '100,000원', '400,000원', '33.3%', '36.4%', '367kg', '73.3%'])
      expect(html).toContain(s);
    expect(html).toContain('예상 이익');
    expect(html).not.toContain('sim-seg loss');
  });

  it('shows the three purchase-price rows with the server scenarios', () => {
    const html = renderToStaticMarkup(<SimResult sim={base} />);
    expect(html).toContain('1,980원/kg');
    expect(html).toContain('2,000원/kg');
    expect(html).toContain('2,138원/kg');
    expect(html).toContain('77.9%');
    expect(html).toContain('최근 24개월 도매가 변동 폭을 적용한 참고 계산');
  });

  it('draws the loss part in red hatching only when the profit is negative', () => {
    const html = renderToStaticMarkup(
      <SimResult sim={{ ...base, profit: -250000, roi_pct: -14.3, break_even_rate_pct: 116.7, break_even_qty: 584 }} />,
    );
    expect(html).toContain('예상 손해');
    expect(html).toContain('sim-seg loss');
    expect(html).toContain('−250,000원');
  });

  it('shows 고정비 미반영 when F is empty and draws no fixed-cost part', () => {
    const sim: Simulation = {
      ...base,
      fixed_cost_entered: false,
      assumptions: { ...base.assumptions, fixed_cost: { value: null, source: null, checked_on: null } },
    };
    const html = renderToStaticMarkup(<SimResult sim={sim} />);
    expect(html).toContain('미반영');
    expect(html).not.toContain('sim-seg fixed');
  });

  it('shows only the reason when the purchase-price range is not available', () => {
    const sim: Simulation = {
      ...base,
      cost_range: { status: 'na', na_reason: '가격 변동성 값이 없어 계산하지 않았어요.', low: null, high: null, caution: false, caution_reason: null },
    };
    const html = renderToStaticMarkup(<SimResult sim={sim} />);
    expect(html).toContain('가격 변동성 값이 없어 계산하지 않았어요.');
    expect(html).not.toContain('sim-vrow');
  });

  it('puts the §5.7 notes under the result', () => {
    const html = renderToStaticMarkup(<SimResult sim={base} />);
    expect(html).toContain('수수료·배송비·폐기 손실은 반영하지 않은 계산이에요.');
    expect(html).toContain('확정 발주량이 아니에요.');
  });
});

describe('pointText', () => {
  it('puts input names first for P1 and P7', () => {
    expect(pointText({ id: 'P1', inputs: ['purchase_price', 'quantity'] })).toBe('매입가, 예상 판매량: 내 추정이에요');
    expect(pointText({ id: 'P7', inputs: ['quantity'] })).toBe('예상 판매량: 확인한 지 30일이 지났어요');
    expect(pointText({ id: 'P5', inputs: [] })).toBe('매입가가 도매가와 30% 이상 차이 나요');
  });
});

describe('SimInputs reference lines', () => {
  it('shows K with month and difference under 매입가', () => {
    const html = inputs(base);
    expect(html).toContain('KAMIS 도매가 22,476.2원/kg (2026-11), 입력값이 91.1% 낮음');
  });

  it('drops the input-to-K difference while the shown answer is an earlier one', () => {
    const html = renderToStaticMarkup(
      <SimInputs draft={draft} onChange={() => {}} sim={base} current={false} errors={{}} marketNote={null} picker={null} points={null} />,
    );
    expect(html).toContain('KAMIS 도매가 22,476.2원/kg (2026-11)');
    expect(html).not.toContain('91.1%');
  });

  it('says the retail reference is not ready while the API has no such field', () => {
    expect(inputs(base)).toContain('KAMIS 소매가 참고 · 준비 중');
  });

  it('shows "-" when the retail reference is null, and the value with the KAMIS unit when present', () => {
    expect(inputs({ ...base, kamis_retail_reference_price: null })).toContain('KAMIS 소매가 참고 -');
    const html = inputs({
      ...base,
      kamis_retail_reference_price: 2057,
      kamis_retail_reference_unit: '1포기',
      kamis_retail_reference_ym: '2026-11',
    });
    expect(html).toContain('KAMIS 소매가 참고 2,057원 (1포기) (2026-11)');
  });

  it('never fills the selling-price input from the reference price', () => {
    const empty: Draft = { ...draft, selling_price: { value: '', source: '경쟁몰 조사', checkedOn: '' } };
    const html = inputs({ ...base, kamis_retail_reference_price: 2057, kamis_retail_reference_unit: 'kg' }, empty);
    expect(html).toMatch(/id="in-selling_price"[^>]*value=""/);
  });
});

describe('SimInputs errors', () => {
  it('uses the DESIGN §14.5 wording for rejected inputs', () => {
    const html = renderToStaticMarkup(
      <SimInputs
        draft={{ ...draft, selling_price: { value: '0', source: '경쟁몰 조사', checkedOn: '' } }}
        onChange={() => {}}
        sim={null}
        current={false}
        errors={{ selling_price: '판매가: 1 이상의 정수만 쓸 수 있음', fixed_cost: '고정비: 0 이상의 정수만 쓸 수 있음', quantity: '예상 판매량: 확인 날짜가 미래임' }}
        marketNote={null}
        picker={null}
        points={null}
      />,
    );
    expect(html).toContain('1 이상의 정수를 넣어 주세요.');
    expect(html).toContain('0 이상의 정수를 넣어 주세요.');
    expect(html).toContain('확인 날짜는 오늘까지만 넣을 수 있어요.');
    expect(html).toContain('aria-invalid="true"');
  });
});

describe('SimInputs base unit while an input is rejected (fe #59)', () => {
  const rejected = { selling_price: '판매가: 1 이상의 정수만 쓸 수 있음' };
  const bad = { ...draft, selling_price: { value: '0', source: '경쟁몰 조사', checkedOn: '' } };
  const render = (sim: Simulation | null) =>
    renderToStaticMarkup(
      <SimInputs draft={bad} onChange={() => {}} sim={sim} current={false} errors={rejected} marketNote={null} picker={null} points={null} />,
    );

  it('keeps 개 from the last good 수박 answer instead of falling back to kg', () => {
    const html = render({ ...base, base_unit: 'count' });
    expect(html).toContain('원/개');
    expect(html).not.toContain('원/kg');
  });

  it('shows no unit guess when there was no good answer yet', () => {
    const html = render(null);
    expect(html).not.toContain('kg');
    expect(html).not.toContain('원/');
  });
});

describe('ReviewMole', () => {
  it('draws the shared mole parts with the glasses, receipt and pencil, hidden from screen readers', () => {
    const html = renderToStaticMarkup(<ReviewMole />);
    expect(html).toContain('href="#fa-moleBody"');
    expect(html).toContain('href="#fa-helmet"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('stroke-dasharray'); // receipt blanks
  });
});
