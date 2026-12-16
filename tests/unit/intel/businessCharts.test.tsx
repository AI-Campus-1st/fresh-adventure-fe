// 비즈니스 분석 C2 slot on the page (DESIGN §7 자료가 띄엄띄엄인 차트, fe #45 review): when the price rows leave months
// empty, the adapter's sentence replaces the chart; when every month has a price, the line chart is drawn.
// Rendered to HTML on the server (react-dom/server), like the chart component tests, so no browser is needed.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import {
  sparseMonthlyPrice,
  type PriceIndexMonthlyResponse,
  type PriceIndexRow,
  type PricesMonthlyResponse,
} from '../../../src/components/charts';
import { BusinessCharts } from '../../../src/features/intel/IntelCharts';

const meta = { as_of: '2026-12-02', sources: ['KAMIS'], notes: [] };

// 24 months, 2024-12 .. 2026-11 (the C2 window comes from these rows)
const YMS = Array.from({ length: 24 }, (_, i) => {
  const d = new Date(2024, 11 + i, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
});

const index: PriceIndexMonthlyResponse = {
  data: {
    item_id: 'F01',
    item_name_ko: '딸기',
    units: { index_pct: 'index' },
    rows: YMS.map(
      (ym): PriceIndexRow => ({ ym, month: Number(ym.slice(5)), shipping_month: true, status: 'available', index_pct: 100, na_reason: null }),
    ),
  },
  meta,
};

const prices = (yms: string[]): PricesMonthlyResponse => ({
  data: {
    item_id: 'F01',
    item_name_ko: '딸기',
    units: { month_avg: 'krw' },
    rows: yms.map((ym) => ({ variety: '설향', ym, month_avg: 20000, unit: '2kg', grade: '상품', price_days: 20 })),
  },
  meta,
});

const render = (p: PricesMonthlyResponse) =>
  renderToStaticMarkup(
    <BusinessCharts
      item={null}
      monthly={{ state: 'loading' }}
      prices={{ state: 'ok', body: p }}
      index={{ state: 'ok', body: index }}
      evidence={{ state: 'loading' }}
    />,
  );

describe('BusinessCharts C2 slot', () => {
  it('shows the sparse sentence instead of the chart when months have no price', () => {
    const sparse = prices(YMS.filter((ym) => ['12', '01', '02', '03', '04'].includes(ym.slice(5))));
    const html = render(sparse);
    expect(html).toContain('data-testid="c2-sparse"');
    expect(html).toContain(sparseMonthlyPrice(sparse, { period: { from: YMS[0]!, to: YMS[23]! } })!.text);
    expect(html).not.toContain('data-testid="c2"');
  });

  it('draws the line chart and no sparse sentence when every month has a price', () => {
    const html = render(prices(YMS));
    expect(html).not.toContain('c2-sparse');
    expect(html).toContain('data-testid="c2"');
  });
});
