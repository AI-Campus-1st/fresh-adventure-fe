// Charts under the three briefing cards: each item's lines and 시세로 계산한 마진율. Values as delivered.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { BriefCharts } from '../../../src/features/briefing/BriefCharts';
import { BRIEFING_EXAMPLE } from '../../../src/features/briefing/briefingExample';
import { BriefingZone } from '../../../src/features/briefing/BriefingZone';
import { ExpectedReturnView, perKg, returnRequest, ReturnTable } from '../../../src/features/briefing/ExpectedReturn';
import { GrowthInterestTrend, matchesCard, monthAt, monthByKey, sharedScale, trendOption } from '../../../src/features/briefing/GrowthInterestTrend';

const b = BRIEFING_EXAMPLE.data;
const s = b.growth_with_interest;

const item = { item_id: 'V05', item_name_ko: '양파', rank: 1, market_growth_pct: 10.4, rel_interest_growth_pct: 43.7, boundary: false, caution: false };
const points = [
  { ym: '2026-04', trade: 5.9, interest: -53.5 },
  { ym: '2026-11', trade: 10.4, interest: 43.7 },
];

describe('거래 성장·관심 우위 lines', () => {
  it('draws trade and interest as two lines, with the card numbers above them', () => {
    const o = JSON.stringify(trendOption(points, { min: -80, max: 80 }, 1).series);
    expect(o).toContain('"거래"');
    expect(o).toContain('"관심"');
    const html = renderToStaticMarkup(<GrowthInterestTrend summary={b.summary} s={{ ...s, items: [item] }} trend={{ V05: points }} price={{}} />);
    expect(html).toMatch(/거래<\/dt><dd>\+10\.4%/);
    expect(html).toMatch(/관심<\/dt><dd>\+43\.7%/);
  });

  it('leaves out an item whose line does not end at the card number', () => {
    expect(matchesCard(points, item)).toBe(true);
    expect(matchesCard(points, { ...item, market_growth_pct: 9.5 })).toBe(false);
    expect(matchesCard(undefined, item)).toBe(false);
    expect(renderToStaticMarkup(<GrowthInterestTrend summary={b.summary} s={{ ...s, items: [item] }} trend={{}} price={{}} />)).toBe('');
  });

  it('shows every item at once on one scale, without buttons', () => {
    const minari = { ...item, item_id: 'V02', item_name_ko: '미나리' };
    const html = renderToStaticMarkup(<GrowthInterestTrend summary={b.summary} s={{ ...s, items: [item, minari] }} trend={{ V05: points, V02: points }} price={{}} />);
    expect(html.match(/brief-trend__item"/g)).toHaveLength(2);
    expect(html).not.toContain('<button');
    expect(html).toContain(b.summary);
    expect(sharedScale([points])).toEqual({ min: -80, max: 80 });
    expect(sharedScale([[{ ym: '2026-11', trade: 0, interest: 95 }]])).toEqual({ min: -80, max: 120 });
  });

  it('goes to the month under the pointer or by the arrow keys, inside the 13 months', () => {
    expect([0, 42, 192, 342, 999].map((x) => monthAt(x, 348, 13))).toEqual([0, 0, 6, 12, 12]);
    expect(['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape', 'Tab'].map((k) => monthByKey(k, 12, 13))).toEqual([11, 12, 0, 12, null, undefined]);
    expect(monthByKey('ArrowLeft', 0, 13)).toBe(0);
  });
});

describe('charts under the cards', () => {
  it('sit under the three cards, only with real data and no opened detail', () => {
    const zone = (isExample: boolean, open: 'growth_with_interest' | null) =>
      renderToStaticMarkup(<BriefingZone briefing={b} isExample={isExample} open={open} onOpen={() => {}} />);
    const html = zone(false, null);
    expect(html).toContain(b.summary);
    expect(html.lastIndexOf('sig-card ')).toBeLessThan(html.indexOf('brief-charts'));
    expect(html.indexOf('brief-charts')).toBeLessThan(html.indexOf('brief-foot'));
    expect(zone(true, null)).not.toContain('brief-charts');
    expect(zone(false, 'growth_with_interest')).not.toContain('brief-charts');
  });

  it('draws nothing without items', () => {
    expect(renderToStaticMarkup(<BriefCharts b={{ ...b, growth_with_interest: { ...s, items: [] } }} />)).toBe('');
  });
});

describe('시세로 계산한 마진율 (예시)', () => {
  const price = { wholesale: 1054, retail: 1967 };

  it('asks the server with the average prices and the starting costs', () => {
    expect(returnRequest('V05', price)).toEqual({
      item_id: 'V05',
      assumptions: {
        selling_price: { value: 1967 },
        purchase_price: { value: 1054 },
        quantity: { value: 1000 },
        commission_pct: { value: 10 },
        shipping_cost: { value: 5700 },
        packaging_cost: { value: 1700 },
        units_per_box: { value: 10 },
      },
    });
  });

  it('shows one number and one sentence, with the prices in the table', () => {
    const sim = { net_margin_pct: -1.2, unit_breakdown: { purchase: 1054, commission: 197, delivery: 740, fixed: 0, profit: -24 } };
    const ok = { state: 'ok' as const, sim };
    const html = renderToStaticMarkup(<ExpectedReturnView s={ok} price={price} name="양파" />).replaceAll('<!-- -->', '');
    for (const v of ['시세로 계산한 마진율', '(예시)', '−1.2%', '1kg당 24원 손해', 'brief-return neg']) expect(html).toContain(v);
    expect(html).not.toContain('1,967원');
    const table = renderToStaticMarkup(<ReturnTable items={[{ id: 'V05', name: '양파', price }]} results={{ V05: ok }} />).replaceAll('<!-- -->', '');
    for (const v of ['양파', '1,967원', '1,054원', '937원', '−24원']) expect(table).toContain(v);
  });

  it('turns a price per piece into 1kg only with a typed weight', () => {
    const mu = { wholesale: 774, retail: 1847, pieces: 1 };
    expect(perKg(mu, '1.5')).toEqual({ wholesale: 774, retail: 1231 });
    expect(perKg({ ...mu, pieces: 10 }, '0.5')?.retail).toBe(369);
    for (const w of ['', '0', '-1', 'abc', '1.2345']) expect(perKg(mu, w)).toBeNull();
    expect(perKg(price, '')).toBe(price);
    const empty = renderToStaticMarkup(<ExpectedReturnView s={{ state: 'none' }} price={mu} name="무" />).replaceAll('<!-- -->', '');
    for (const v of ['마트 평균 1개 1,847원', '무 1개 무게 (kg)', '을 넣으면 계산해요']) expect(empty).toContain(v);
    expect(empty).not.toContain('%');
    const sim = { net_margin_pct: -110.9, unit_breakdown: { purchase: 774, commission: 123, delivery: 740, fixed: 0, profit: -406 } };
    const items = [{ id: 'V03', name: '무', price: mu, weight: '1.5' }];
    expect(renderToStaticMarkup(<ReturnTable items={items} results={{ V03: { state: 'ok', sim } }} />)).toContain('1개 1.5kg일 때');
  });

  it('is neither gain nor loss at 0 won', () => {
    const sim = { net_margin_pct: 0, unit_breakdown: { purchase: 1000, commission: 0, delivery: 0, fixed: 0, profit: 0 } };
    const html = renderToStaticMarkup(<ExpectedReturnView s={{ state: 'ok', sim }} price={price} name="양파" />);
    expect(html).not.toMatch(/brief-return (pos|neg)/);
    expect(html).toContain('이익도 손해도 없어요');
  });

  it('shows no number without a result', () => {
    for (const state of ['none', 'loading', 'error'] as const) expect(renderToStaticMarkup(<ExpectedReturnView s={{ state }} price={price} name="양파" />)).not.toContain('%');
  });
});
