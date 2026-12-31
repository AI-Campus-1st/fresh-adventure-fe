// 마케팅 분석 C5 slot on the page with the MK02 `/onset` API (be #22): the calendar waits for `/onset`, draws the
// interest-start cell when it arrives, and is still drawn without that row (plus one line) when `/onset` fails.
// Rendered to HTML on the server (react-dom/server), like businessCharts.test.tsx.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { ItemApi, ItemsResponse, OnsetResponse, PriceIndexMonthlyResponse, PriceIndexRow } from '../../../src/components/charts';
import { SeasonCalendar } from '../../../src/features/intel/IntelCharts';
import type { Loaded } from '../../../src/hooks/useApi';

const meta = { as_of: '2026-12-07', sources: ['KAMIS'], notes: [] };

const item: ItemApi = {
  item_id: 'F01',
  item_name_ko: '딸기',
  item_name_en: 'Strawberry',
  item_group: 'Fruit',
  shipping_season: { status: 'available', na_reason: null, season_type: 'seasonal', basis: 'kamis', season_start_month: 12, season_end_month: 5 },
};
const items: ItemsResponse = { data: [item], meta };

// 24 months, 2024-12 .. 2026-11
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

const onsetOf = (item_id: string, week: number | null): OnsetResponse => ({
  data: {
    item_id,
    item_name_ko: '딸기',
    onset_week: week,
    basis: 'shopping',
    status: week === null ? 'na' : 'available',
    na_reason: week === null ? '예년 시작 주가 일정하지 않음' : null,
    units: { onset_week: 'iso_week' },
  },
  meta: { as_of: '2026-12-07', sources: ['NAVER DataLab Shopping Insight'], notes: [] },
});

const render = (onset: Loaded<OnsetResponse>) =>
  renderToStaticMarkup(<SeasonCalendar item={item} items={{ state: 'ok', body: items }} index={{ state: 'ok', body: index }} onset={onset} />);

describe('SeasonCalendar C5 slot with /onset', () => {
  it('draws the interest-start cell in the month of the API week (ISO 43 -> 2026-10-22, October)', () => {
    const html = render({ state: 'ok', body: onsetOf('F01', 43) });
    expect(html).toContain('data-testid="c5"');
    expect(html).toContain('<tr data-row="interest">');
    expect(html).toMatch(/data-month="10" data-onset="true"/);
    expect(html).toContain('10월 넷째 주쯤');
  });

  it('shows the na sentence row for an item without an onset week (무·양파)', () => {
    const html = render({ state: 'ok', body: onsetOf('F01', null) });
    expect(html).toContain('<tr data-row="interest">');
    expect(html).toContain('해마다 시작하는 때가 달라요');
    expect(html).not.toContain('data-onset="true"');
  });

  it('waits while /onset is loading, and ignores the previous item\'s body', () => {
    for (const onset of [{ state: 'loading' } as const, { state: 'ok', body: onsetOf('V01', 32) } as const]) {
      const html = render(onset);
      expect(html).toContain('불러오는 중');
      expect(html).not.toContain('data-testid="c5"');
    }
  });

  it('draws the calendar without the interest row when /onset fails, with one line', () => {
    const html = render({ state: 'error', status: 404, message: 'HTTP 404' });
    expect(html).toContain('data-testid="c5"');
    expect(html).not.toContain('data-row="interest"');
    expect(html).toContain('관심 시작 줄을 불러오지 못했어요.');
    expect(html).not.toContain('HTTP 404'); // no technical status text on the screen (fe #50 review)
  });
});
