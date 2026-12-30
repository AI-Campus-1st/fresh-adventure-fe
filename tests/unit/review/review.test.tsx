// 도입 검토 (BS03) screen parts on POST /v1/simulations responses (fe #30, BUSINESS_ANALYTICS §5.4–§5.7).
// The base response is a real local answer (be #33 12e83ec, 고추 V08, P=3,000 C=2,000 Q=500 F=100,000, r=10 S=3,000 G=1,000 B=10; 2026-12-21).
// Rendered to HTML on the server (react-dom/server), like the other component tests, so no browser is needed.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ReviewMole } from '../../../src/features/review/ReviewMole';
import { costStart, pointText } from '../../../src/features/review/labels';
import { SimInputs } from '../../../src/features/review/SimInputs';
import { PriceBasisFilter, SimHead, SimResult } from '../../../src/features/review/SimResult';
import { KamisHistoryStrip, TargetCost, windowMonths } from '../../../src/features/review/TargetBlocks';
import { restoreDraft, toAssumptions, type Draft } from '../../../src/features/review/useSimulation';
import type { Simulation } from '../../../src/services/api/simulationTypes';

const NOTES: Simulation['notes'] = [
  { key: 'whole', text: 'MD가 입력한 가정에 따른 계산이에요. 예측이나 추천이 아니에요.' },
  { key: 'all_sold', text: '가정한 수량을 모두 판매할 때' },
  { key: 'margin', text: '고정비 반영 전' },
  { key: 'net_margin', text: '고정비까지 뺀 값' },
  { key: 'not_included', text: '광고비·폐기 손실·반품 손실·부가세는 반영하지 않은 계산이에요.' },
  { key: 'break_even', text: '매입 금액과 고정비를, 수수료와 배송·포장비를 빼고 받는 돈으로 회수하는 기준이에요.' },
  { key: 'break_even_price', text: '모두 팔렸을 때 기준이에요.' },
  { key: 'order', text: '확정 발주량이 아니에요.' },
  { key: 'cost_range', text: '입력한 매입가를 평소 가격으로 보고, 최근 24개월 도매가 변동 폭을 적용한 참고 계산이에요.' },
];

const val = (value: number | null) => ({ value, source: null, checked_on: null });

const base: Simulation = {
  item_id: 'V08',
  item_name_ko: '고추',
  item_name_en: 'Dried red pepper',
  item_group: 'Vegetable',
  status: 'available',
  na_reason: null,
  formula_version: 'BS03-0.2',
  base_unit: 'kg',
  assumptions: {
    selling_price: { value: 3000, source: '경쟁몰 조사', checked_on: null },
    purchase_price: { value: 2000, source: 'own_estimate', checked_on: null },
    quantity: { value: 500, source: 'own_estimate', checked_on: '2026-10-01' },
    fixed_cost: val(100000),
    commission_pct: val(10),
    shipping_cost: val(3000),
    packaging_cost: val(1000),
    units_per_box: val(10),
  },
  fixed_cost_entered: true,
  revenue: 1500000,
  order_amount: 1000000,
  profit: 50000,
  margin_pct: 10.0,
  net_margin_pct: 3.3,
  roi_pct: 4.5,
  break_even_rate_pct: 95.7,
  break_even_qty: 479,
  break_even_qty_exact: 478.26,
  break_even_price: 2889,
  unit_breakdown: { purchase: 2000, commission: 300, delivery: 400, fixed: 200, profit: 100 },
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
    low: { purchase_price: 1980, margin_pct: 10.7, net_margin_pct: 4.0, break_even_qty: 474, break_even_rate_pct: 94.8 },
    high: { purchase_price: 2138, margin_pct: 5.4, net_margin_pct: -1.3, break_even_qty: 509, break_even_rate_pct: 101.7 },
    caution: false,
    caution_reason: null,
  },
  units: {},
  notes: NOTES,
};

/** 손해: P=2,500 (same costs) — the costs fill the bar and 모자라는 돈 is hatched. */
const lossSim: Simulation = {
  ...base,
  assumptions: { ...base.assumptions, selling_price: { value: 2500, source: '경쟁몰 조사', checked_on: null } },
  profit: -150000,
  break_even_price: 2889,
  break_even_qty: null,
  break_even_qty_exact: null,
  break_even_rate_pct: null,
  unit_breakdown: { purchase: 2000, commission: 250, delivery: 400, fixed: 200, profit: -350 },
};

const cost = (value: string, start = false) => ({ value, source: '', checkedOn: '', start });
const draft: Draft = {
  selling_price: { value: '3000', source: '경쟁몰 조사', checkedOn: '' },
  purchase_price: { value: '2000', source: '내 추정', checkedOn: '' },
  quantity: { value: '500', source: '내 추정', checkedOn: '2026-10-01' },
  fixed_cost: { value: '100000', source: '견적', checkedOn: '' },
  commission_pct: cost('10', true),
  shipping_cost: cost('3000', true),
  packaging_cost: cost('1000', true),
  units_per_box: cost('10', true),
};

const inputs = (sim: Simulation | null, d: Draft = draft) =>
  renderToStaticMarkup(
    <SimInputs draft={d} onChange={() => {}} sim={sim} current errors={{}} marketNote={null} picker={null} points={null} />,
  );

describe('SimHead', () => {
  it('leads with the profit the server returned, the break-even line under it; MD 가정 계산 always shows, the whole note sits behind ⓘ', () => {
    const html = renderToStaticMarkup(<SimHead sim={base} itemName="양파" />);
    expect(html).toContain('양파 500kg을 모두 팔면');
    expect(html).toContain('50,000원</span> 남아요');
    expect(html).toContain('500kg 중 479kg을 팔면 비용을 회수해요');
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

  it('says the costs cannot be recovered when the server has no break-even quantity (U ≤ 0)', () => {
    const html = renderToStaticMarkup(<SimHead sim={lossSim} />);
    expect(html).toContain('150,000원</span> 손해예요');
    expect(html).toContain('팔수록 손해라 비용을 회수할 수 없어요');
  });

  it('shows the server note when 배송비·포장비 are not in the calculation', () => {
    const sim: Simulation = { ...base, notes: [...NOTES, { key: 'delivery_missing', text: '배송비·포장비 미반영' }] };
    expect(renderToStaticMarkup(<SimHead sim={sim} />)).toContain('배송비·포장비 미반영');
    expect(renderToStaticMarkup(<SimHead sim={base} />)).not.toContain('미반영');
  });

  it('counts 0 profit as 남아요, not 손해', () => {
    const html = renderToStaticMarkup(<SimHead sim={{ ...base, profit: 0 }} />);
    expect(html).toContain('0원</span> 남아요');
  });

  it('uses 개 for 수박 (count base unit)', () => {
    const html = renderToStaticMarkup(<SimHead sim={{ ...base, base_unit: 'count' }} />);
    expect(html).toContain('500개 중 479개를 팔면');
  });
});

describe('SimResult', () => {
  it('shows the server ratios as returned, 마진율 = net margin with the pre-fixed-cost margin behind ⓘ', () => {
    const html = renderToStaticMarkup(<SimResult sim={base} />);
    for (const s of ['3.3%', '4.5%', '479kg', '95.7%', '고정비까지 뺀 값', '10.0%']) expect(html).toContain(s);
  });

  it('places 손해 안 보는 가격 and 내 판매가 on the price line', () => {
    const html = renderToStaticMarkup(<SimResult sim={base} />);
    expect(html).toContain('얼마에 팔아야 남을까?');
    expect(html).toContain('손해 안 보는 가격 <b>2,889원</b>');
    expect(html).toContain('내 판매가 3,000원');
    expect(html).toContain('보다 높아요');
    expect(html).toContain('모두 팔렸을 때 기준이에요.');
    expect(renderToStaticMarkup(<SimResult sim={lossSim} />)).toContain('보다 낮아요');
    const even: Simulation = {
      ...base,
      assumptions: { ...base.assumptions, selling_price: { value: 2889, source: '경쟁몰 조사', checked_on: null } },
    };
    expect(renderToStaticMarkup(<SimResult sim={even} />)).toContain('내 판매가가 손해 안 보는 가격과 같아요.');
  });

  it('splits 1kg into the server unit_breakdown amounts', () => {
    const html = renderToStaticMarkup(<SimResult sim={base} />);
    expect(html).toContain('1kg을 3,000원에 팔면 어디에 쓰일까?');
    expect(html).toContain('매입가 2,000원, 수수료 300원, 배송·포장비 400원, 고정비 200원, 남는 돈 100원');
    expect(html).toContain('sim-useg profit');
    expect(html).not.toContain('sim-ushort');
  });

  it('hatches the part the price does not cover when one unit loses money', () => {
    const html = renderToStaticMarkup(<SimResult sim={lossSim} />);
    expect(html).toContain('모자라는 돈');
    expect(html).toContain('sim-ushort');
    expect(html).not.toContain('sim-useg profit');
    expect(html).toContain('회수할 수 없어요');
  });

  it('shows 미반영 for empty cost inputs instead of an amount', () => {
    const sim: Simulation = {
      ...base,
      fixed_cost_entered: false,
      assumptions: { ...base.assumptions, fixed_cost: val(null), units_per_box: val(null) },
      unit_breakdown: { purchase: 2000, commission: 300, delivery: 0, fixed: 0, profit: 700 },
    };
    const html = renderToStaticMarkup(<SimResult sim={sim} />);
    expect(html).toContain('배송·포장비 미반영');
    expect(html).toContain('고정비 미반영');
    expect(html).toContain('수수료 300원');
  });

  it('shows the three purchase-price rows with the server scenarios', () => {
    const html = renderToStaticMarkup(<SimResult sim={base} />);
    expect(html).toContain('1,980원/kg');
    expect(html).toContain('2,000원/kg');
    expect(html).toContain('2,138원/kg');
    expect(html).toContain('101.7%');
    expect(html).toContain('최근 24개월 도매가 변동 폭을 적용한 참고 계산');
  });

  it('says a scenario cannot recover the costs when its rate is null', () => {
    const cr = base.cost_range!;
    const sim: Simulation = {
      ...base,
      cost_range: { ...cr, high: { ...cr.high!, break_even_qty: null, break_even_rate_pct: null } },
    };
    expect(renderToStaticMarkup(<SimResult sim={sim} />)).toContain('팔수록 손해라 회수할 수 없어요');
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
    expect(html).toContain('광고비·폐기 손실·반품 손실·부가세는 반영하지 않은 계산이에요.');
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
    expect(inputs(base)).toContain('대형마트 등 유통업체 판매가 · 준비 중');
  });

  it('shows "-" when the retail reference is null', () => {
    const html = inputs({ ...base, kamis_retail_reference_price: null });
    expect(html).toContain('대형마트 등 유통업체 판매가 -');
    expect(html).not.toContain('매장 판매가예요');
  });

  it('uses the BUSINESS_ANALYTICS §5.7 wording with the unit rules of §5.5.1', () => {
    const r = { kamis_retail_reference_price: 2057, kamis_retail_reference_ym: '2026-11' };
    const kg = inputs({ ...base, ...r, kamis_retail_reference_unit: 'kg' });
    expect(kg).toContain('대형마트 등 유통업체 판매가 (KAMIS, 2026년 11월) 2,057원/kg');
    expect(kg).toContain('매장 판매가예요. 온라인 판매가와 다를 수 있어요.');
    expect(kg).not.toContain('1kg 판매가와 바로 비교할 수 없어요');

    const cabbage = inputs({ ...base, ...r, item_name_ko: '배추', kamis_retail_reference_unit: '1포기' });
    expect(cabbage).toContain('(KAMIS, 2026년 11월) 1포기 2,057원');
    expect(cabbage).toContain('개·포기 단위 가격이라 1kg 판매가와 바로 비교할 수 없어요.');

    const weighed = inputs({ ...base, ...r, item_name_ko: '배추', kamis_retail_reference_unit: '1포기', kamis_retail_reference_price_per_kg: 822.8 });
    expect(weighed).toContain('1포기 2,057원 · 822.8원/kg');
    expect(weighed).toContain('내가 넣은 무게로 계산한 1kg 가격이에요.');
    expect(weighed).not.toContain('바로 비교할 수 없어요');

    const melon = inputs({ ...base, ...r, item_name_ko: '수박', base_unit: 'count', kamis_retail_reference_unit: '1개' });
    expect(melon).toContain('2,057원/개');
    expect(melon).not.toContain('1kg 판매가와 바로 비교할 수 없어요');

    const garlic = inputs({ ...base, ...r, item_name_ko: '마늘', kamis_retail_reference_unit: 'kg' });
    expect(garlic).toContain('대형마트 판매가는 품종을 나누지 않아요.');
  });

  it('never fills the selling-price input from the reference price', () => {
    const empty: Draft = { ...draft, selling_price: { value: '', source: '경쟁몰 조사', checkedOn: '' } };
    const html = inputs({ ...base, kamis_retail_reference_price: 2057, kamis_retail_reference_unit: 'kg' }, empty);
    expect(html).toMatch(/id="in-selling_price"[^>]*value=""/);
  });
});

describe('SimInputs source', () => {
  it('starts with "출처 선택" until the MD picks a source (fe #59)', () => {
    const html = inputs(base, { ...draft, selling_price: { value: '3000', source: '', checkedOn: '' } });
    expect(html).toContain('<summary>출처 선택 · 확인 날짜 없음</summary>');
    expect(html).toMatch(/<option value="" disabled="" selected="">출처 선택<\/option><option>경쟁몰 조사<\/option>/);
  });
});

describe('SimInputs costs', () => {
  it('shows the four cost inputs with the §5.7 start-value sentences', () => {
    const html = inputs(base);
    for (const s of ['수수료', '배송비', '포장비', '한 상자 양', '시작값이에요. 우리 회사 값으로 바꿔요.', '수수료 평균에는 물류비가 일부 들어 있어 배송비와 겹칠 수 있어요.'])
      expect(html).toContain(s);
    expect(html).toContain('상자 크기에 따라 배송·포장비가 크게 달라져요. 실제 상자 양으로 바꿔 주세요.');
  });

  it('starts 배송비 5,700원 (수박 4,700원) and 포장비 1,700원 (BUSINESS_ANALYTICS v0.19 §5.1)', () => {
    expect(costStart('shipping_cost', 'V05')).toBe('5700');
    expect(costStart('shipping_cost', 'F02')).toBe('4700');
    expect(costStart('packaging_cost', 'V05')).toBe('1700');
    expect(costStart('packaging_cost', 'F02')).toBe('1700');
    expect(costStart('commission_pct', 'V05')).toBe('10');
    expect(costStart('units_per_box', 'F02')).toBe('1');
  });

  it('says the counter price is a starting value only while 배송비 is unchanged (§5.7)', () => {
    const counter = '우체국 창구 요금이라 회사 계약 요금보다 비쌀 수 있어요.';
    expect(inputs(base)).toContain(counter);
    expect(inputs(base, { ...draft, shipping_cost: cost('4000') })).not.toContain(counter);
    expect(inputs(base, { ...draft, shipping_cost: cost('4000') })).toContain('수수료 평균에는 물류비가 일부 들어 있어 배송비와 겹칠 수 있어요.');
  });

  it('moves an unchanged old starting value to v0.19 but keeps what the MD typed', () => {
    const old = { ...draft, shipping_cost: cost('3000', true), packaging_cost: cost('1200') };
    const d = restoreDraft(old, 'V05');
    expect(d.shipping_cost).toMatchObject({ value: '5700', start: true });
    expect(d.packaging_cost).toMatchObject({ value: '1200', start: false });
    expect(d.selling_price.value).toBe('3000');
    expect(restoreDraft(old, 'F02').shipping_cost.value).toBe('4700');
  });

  it('drops the box warning once the MD changes the box size', () => {
    const html = inputs(base, { ...draft, units_per_box: cost('5') });
    expect(html).not.toContain('실제 상자 양으로 바꿔 주세요');
  });

  it('says 배송비·포장비 미반영 when the box size is empty', () => {
    expect(inputs(base, { ...draft, units_per_box: cost('') })).toContain('배송비·포장비 미반영');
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
    expect(html).not.toMatch(/원\/(kg|개)/);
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

describe('행사가 (DESIGN §14.5, 12/29)', () => {
  const withPromo = (promo: string, err?: string) =>
    renderToStaticMarkup(
      <SimInputs
        draft={draft}
        onChange={() => {}}
        sim={base}
        current
        errors={{}}
        marketNote={null}
        picker={null}
        points={null}
        promo={promo}
        onPromo={() => {}}
        promoErr={err}
      />,
    );

  it('shows an optional 행사가 input in won under 판매가, only when the page wires it', () => {
    const html = withPromo('2700');
    expect(html).toContain('행사가<i>선택</i>');
    expect(html).toContain('value="2,700"');
    expect(html).toContain('원/kg');
    expect(html).toContain('넣으면 결과 위에서 정가와 행사가를 바꿔 볼 수 있어요.');
    expect(html.indexOf('in-selling_price')).toBeLessThan(html.indexOf('in-promo'));
    expect(inputs(base)).not.toContain('in-promo');
  });

  it('puts the server 판매가 message under 행사가 when 행사가 was sent', () => {
    expect(withPromo('0', 'Input should be greater than or equal to 1')).toContain('1 이상의 정수를 넣어 주세요.');
  });

  it('sends 행사가 in place of 판매가 with 판매가 source, and leaves the other inputs alone', () => {
    const a = toAssumptions(draft, '2700');
    expect(a.selling_price).toEqual({ value: 2700, source: '경쟁몰 조사', checked_on: null });
    expect(a.purchase_price.value).toBe(2000);
    expect(toAssumptions(draft, null).selling_price.value).toBe(3000);
  });

  it('shows [정가 | 행사가] with the typed prices and no discount %', () => {
    const html = renderToStaticMarkup(<PriceBasisFilter regular="3000" promo="2700" basis="promo" onPick={() => {}} />);
    expect(html).toContain('aria-pressed="false">정가 3,000원</button>');
    expect(html).toContain('aria-pressed="true">행사가 2,700원</button>');
    expect(html).toContain('행사가로 계산한 결과예요. 확인할 점도 행사가 기준이에요.');
    expect(html).not.toMatch(/\d+(\.\d+)?%/);
    const regular = renderToStaticMarkup(<PriceBasisFilter regular="3000" promo="2700" basis="regular" onPick={() => {}} />);
    expect(regular).not.toContain('행사가로 계산한 결과예요');
  });

  it('names the price 행사가 on the price line when the answer is for 행사가', () => {
    const html = renderToStaticMarkup(<SimResult sim={base} promo />);
    expect(html).toContain('행사가가 손해 안 보는 가격');
    expect(html).not.toContain('내 판매가');
    expect(renderToStaticMarkup(<SimResult sim={base} />)).toContain('내 판매가가 손해 안 보는 가격');
  });
});

// be #41 shapes, from the local API (양파 V05, 판매가 1,743원, 매입가 900원, 목표 마진 0%, v0.19 costs).
const TARGET_NOTES: Simulation['notes'] = [
  { key: 'target_cost', text: '목표 마진 0%를 남기려면 1kg에 828원까지 살 수 있어요.' },
  { key: 'target_gap', text: '견적이 목표 원가보다 72원 높아요.' },
  { key: 'target_discount', text: '지금 판매가로도 목표 마진에 못 미쳐요. 목표 마진을 맞추려면 판매가가 1,823원 이상이어야 해요.' },
  { key: 'target_discount_no_loss', text: '지금 판매가로도 손해예요.' },
  { key: 'target_ad', text: '광고비 여유가 없어요. 목표 마진까지 매출의 4.1%p(71,300원)가 모자라요.' },
  {
    key: 'kamis_history_result',
    text: '최근 24개월(2024-12~2026-11) 중 KAMIS 도매가가 있는 24개월 가운데 5개월은 도매가가 입력한 매입가보다 낮았어요.',
  },
  { key: 'kamis_history_range', text: '이 기간 도매가 692~1,843원/kg (최저 2026-05, 최고 2025-03)' },
  { key: 'kamis_history', text: 'KAMIS 도매가 월평균이에요. 실제 매입 원가와 다르고, 물가 상승은 반영하지 않았어요.' },
];
const target = {
  status: 'available' as const,
  na_reason: null,
  max_purchase_price: 828,
  purchase_price_gap: 72,
  min_selling_price: 1823,
  discount_limit_pct: null,
  break_even_discount_limit_pct: null,
  ad_limit: null,
  ad_limit_pct: null,
  ad_shortfall: 71300,
  ad_shortfall_pct: 4.1,
};
const onion: Simulation = {
  ...base,
  notes: [...NOTES, ...TARGET_NOTES],
  target_margin: target,
  kamis_history: {
    status: 'available',
    na_reason: null,
    from_ym: '2024-12',
    to_ym: '2026-11',
    months_with_price: 2,
    months_lower: 1,
    months_equal: 0,
    months_higher: 1,
    min_price: 692,
    min_ym: '2026-05',
    max_price: 1843.3,
    max_ym: '2025-03',
    mixed_varieties: false,
    rows: [
      { ym: '2025-03', price: 1843.3, compare: 'higher' },
      { ym: '2026-05', price: 692, compare: 'lower' },
    ],
  },
};
const withLimits: Simulation = {
  ...onion,
  notes: [
    ...NOTES,
    { key: 'target_cost', text: '목표 마진 10%를 남기려면 1kg에 2,140원까지 살 수 있어요.' },
    { key: 'target_gap', text: '견적이 목표 원가 안에 있어요.' },
    { key: 'target_limits', text: '할인 한도는 광고비를 쓰지 않을 때, 광고비 한도는 할인하지 않을 때예요. 둘을 더해서 쓸 수 없어요.' },
    { key: 'target_not_advice', text: '쓸 수 있는 한도예요. 이만큼 할인하거나 광고하라는 뜻은 아니에요.' },
  ],
  target_margin: {
    ...target,
    max_purchase_price: 2140,
    purchase_price_gap: -140,
    min_selling_price: 2834,
    discount_limit_pct: 5.5,
    break_even_discount_limit_pct: 15.2,
    ad_limit: 120000,
    ad_limit_pct: 8.0,
    ad_shortfall: null,
    ad_shortfall_pct: null,
  },
};

describe('목표 원가 (be #41, §5.2.1)', () => {
  it('shows the target cost and the server sentences as they are', () => {
    const html = renderToStaticMarkup(<TargetCost sim={onion} />);
    expect(html).toContain('목표 원가 <small>(살 수 있는 최고 매입가)</small>');
    expect(html).toContain('828원<span>/kg</span>');
    expect(html).toContain('견적이 목표 원가보다 72원 높아요.');
    expect(html).toContain('1,823원/kg');
    expect(html).toContain('목표 마진을 맞추려면 판매가가 1,823원 이상이어야 해요.');
    expect(html).toContain('목표 마진까지 매출의 4.1%p(71,300원)가 모자라요.');
  });

  it('shows only the target cost before 매입가 is entered', () => {
    const noQuote: Simulation = {
      ...onion,
      status: 'na',
      assumptions: { ...onion.assumptions, purchase_price: { value: null, source: null, checked_on: null } },
      target_margin: { ...target, purchase_price_gap: null, min_selling_price: null, ad_shortfall: null, ad_shortfall_pct: null },
      notes: [TARGET_NOTES[0]!],
    };
    const html = renderToStaticMarkup(<TargetCost sim={noQuote} />);
    expect(html).toContain('828원');
    expect(html).not.toContain('광고비 한도');
    expect(html).not.toContain('할인 한도');
  });

  it('shows the limits and hides the discount limits while 행사가 is shown', () => {
    const regular = renderToStaticMarkup(<TargetCost sim={withLimits} />);
    expect(regular).toContain('5.5%');
    expect(regular).toContain('15.2%');
    expect(regular).toContain('120,000원 (매출의 8.0%)');
    expect(regular).toContain('둘을 더해서 쓸 수 없어요.');
    expect(regular).toContain('이만큼 할인하거나 광고하라는 뜻은 아니에요.');
    const promo = renderToStaticMarkup(<TargetCost sim={withLimits} promo />);
    expect(promo).not.toContain('할인 한도 (');
    expect(promo).not.toContain('둘을 더해서 쓸 수 없어요.');
    expect(promo).toContain('120,000원');
    expect(promo).toContain('할인 한도는 정가 기준이에요.');
  });

  it('shows the na reason and nothing without a target margin', () => {
    const na: Simulation = { ...onion, target_margin: { ...target, status: 'na', na_reason: '수수료와 목표 마진을 더하면 100% 이상이라 어떤 판매가로도 맞출 수 없어요.' } };
    expect(renderToStaticMarkup(<TargetCost sim={na} />)).toContain('100% 이상이라');
    expect(renderToStaticMarkup(<TargetCost sim={{ ...base, target_margin: null }} />)).toBe('');
  });

  it('sends 목표 마진 only when typed', () => {
    expect(toAssumptions(draft, null, '10.5').target_margin_pct).toBe(10.5);
    expect('target_margin_pct' in toAssumptions(draft, null, '')).toBe(false);
  });
});

describe('KAMIS 도매가 24개월 비교 (be #41, §5.5.2)', () => {
  it('draws one cell per month, blank where the server has no price', () => {
    expect(windowMonths('2024-12', '2026-11')).toHaveLength(24);
    const html = renderToStaticMarkup(<KamisHistoryStrip sim={onion} />);
    expect(html.match(/<li class="(lower|equal|higher|none)"/g)).toHaveLength(24);
    expect(html.match(/<li class="none"/g)).toHaveLength(22);
    expect(html).toContain('2026-05 692원/kg · 도매가가 매입가보다 낮은 달');
    expect(html).toContain('도매가가 매입가보다 낮은 달 1개월');
    expect(html).toContain('5개월은 도매가가 입력한 매입가보다 낮았어요.');
    expect(html).toContain('이 기간 도매가 692~1,843원/kg');
  });

  it('shows the server reason when the comparison is hidden', () => {
    const na: Simulation = {
      ...onion,
      kamis_history: { ...onion.kamis_history!, status: 'na', na_reason: 'KAMIS 도매가가 있는 달이 6개월 미만이라 24개월 비교를 보여 주지 않아요.', rows: [] },
    };
    const html = renderToStaticMarkup(<KamisHistoryStrip sim={na} />);
    expect(html).toContain('6개월 미만이라');
    expect(html).not.toContain('sim-hist__strip');
  });
});
