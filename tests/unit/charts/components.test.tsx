// Chart components C1–C5 and their ECharts options (CHART_INTERFACE §4–§6). Components are rendered to HTML on the
// server (react-dom/server), so no browser is needed; ECharts itself draws only in the browser (EChart.tsx effect).

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { CompareBar } from '../../../src/components/charts/CompareBar';
import { MonthlyPriceLine } from '../../../src/components/charts/MonthlyPriceLine';
import { MonthlyVolumeLine } from '../../../src/components/charts/MonthlyVolumeLine';
import { barExtent, barSlotText, compareBarOption, escapeHtml, priceLineOption, volumeLineOption } from '../../../src/components/charts/options';
import { HEATMAP_NOTE } from '../../../src/components/charts';
import { PriceIndexHeatmap } from '../../../src/components/charts/PriceIndexHeatmap';
import { SeasonBandLegend, SeasonalityCalendar } from '../../../src/components/charts/SeasonalityCalendar';
import type {
  ChartSourceMeta,
  CompareBarItem,
  CompareBarProps,
  HeatmapCell,
  MonthlyPriceLineProps,
  MonthlyVolumeLineProps,
  PriceIndexHeatmapProps,
  SeasonalityCalendarProps,
} from '../../../src/components/charts/types';

const meta = (source: string, from: string, to: string, notes?: string[]): ChartSourceMeta => ({
  source,
  period: { from, to },
  asOf: '2026-12-02',
  ...(notes ? { notes } : {}),
});
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

// ---- C1 ----

const volume: MonthlyVolumeLineProps = {
  meta: meta('aT 공영도매시장 정산정보', '2021-05', '2021-08'),
  ariaLabel: '단감 월별 도매 거래량 (톤)',
  testId: 'c1',
  unitLabel: '톤',
  series: [
    {
      itemId: 'F08',
      name: '단감',
      slot: 0,
      points: [
        { ym: '2021-05', value: 2.12, status: 'available' },
        { ym: '2021-06', value: 0, status: 'available', note: '거래 없음' },
        { ym: '2021-07', value: null, status: 'na', naReason: null },
        { ym: '2021-08', value: 3.14, status: 'available' },
      ],
    },
  ],
  footnotes: ['2021-07 데이터 없음'],
};

describe('C1 MonthlyVolumeLine', () => {
  it('option: one line, null stays null (gap), real 0 stays 0, no legend', () => {
    const o = volumeLineOption(volume) as {
      series: Array<{ data: Array<{ value: number | null; symbol: string }>; connectNulls: boolean }>;
      legend: { show: boolean };
    };
    expect(o.series).toHaveLength(1);
    expect(o.series[0]!.data.map((d) => d.value)).toEqual([2.12, 0, null, 3.14]);
    expect(o.series[0]!.data.map((d) => d.symbol)).toEqual(['none', 'none', 'none', 'circle']); // 3.14 stands alone
    expect(o.series[0]!.connectNulls).toBe(false);
    expect(o.legend.show).toBe(false);
  });

  it('renders caption, footnote and a table with data-* values', () => {
    const html = renderToStaticMarkup(<MonthlyVolumeLine {...volume} />);
    expect(html).toContain('data-testid="c1"');
    expect(html).toContain('aT 공영도매시장 정산정보 · 2021-05 ~ 2021-08 · 기준일 2026-12-02');
    expect(html).toContain('2021-07 데이터 없음');
    expect(html).toContain('data-ym="2021-06" data-status="available" data-value="0"');
    expect(html).toContain('거래 없음');
    expect(html).toContain('data-ym="2021-07" data-status="na" data-value=""');
  });

  it('insufficient evidence: N/A badge instead of the chart, no table', () => {
    const html = renderToStaticMarkup(
      <MonthlyVolumeLine
        {...volume}
        evidence={{ indicatorId: 'bs01', status: 'insufficient', naCode: 'insufficient_coverage', naReason: '거래 기간 부족', coveragePct: 40, note: null }}
      />,
    );
    expect(html).toContain('data-evidence="insufficient"');
    expect(html).toContain('fa-na-badge');
    expect(html).toContain('거래 기간 부족');
    expect(html).not.toContain('fa-chart__canvas');
    expect(html).not.toContain('표로 보기');
  });
});

// ---- C2 ----

const price: MonthlyPriceLineProps = {
  meta: meta('KAMIS', '2025-09', '2025-10', ['시장 가격 ≠ 매입 원가']),
  ariaLabel: '사과 월평균 도매가격',
  unitLabel: '원/10kg',
  series: [
    {
      itemId: 'F04',
      name: '사과 후지(05)',
      slot: 0,
      points: [
        { ym: '2025-09', value: 60000, status: 'available', note: '조사 20일' },
        { ym: '2025-10', value: null, status: 'na', naReason: null },
      ],
    },
    {
      itemId: 'F04',
      name: '사과 홍로(07)',
      slot: 1,
      points: [
        { ym: '2025-09', value: 70000, status: 'available', note: '조사 20일' },
        { ym: '2025-10', value: 73645, status: 'available', note: '조사 11일' },
      ],
    },
  ],
};

describe('C2 MonthlyPriceLine', () => {
  it('option: one line per variety in slot colours, legend for 2+', () => {
    const o = priceLineOption(price) as {
      series: Array<{ name: string; lineStyle: { color: string } }>;
      legend: { show: boolean };
      yAxis: { name: string };
    };
    expect(o.series.map((s) => s.name)).toEqual(['사과 후지(05)', '사과 홍로(07)']);
    expect(o.series.map((s) => s.lineStyle.color)).toEqual(['#0ca678', '#4c8df6']);
    expect(o.legend.show).toBe(true);
    expect(o.yAxis.name).toBe('원/10kg');
  });

  it('shows the API note and the survey days in the table', () => {
    const html = renderToStaticMarkup(<MonthlyPriceLine {...price} />);
    expect(html).toContain('시장 가격 ≠ 매입 원가');
    expect(html).toContain('73,645원/10kg');
    expect(html).toContain('조사 11일');
  });

  it('single variety: 조사 n일 from priceDays, only where there is a value', () => {
    const single: MonthlyPriceLineProps = {
      ...price,
      series: [{ ...price.series[0]!, points: price.series[0]!.points.map(({ note: _n, ...p }) => p) }],
      priceDays: { '2025-09': 20, '2025-10': null },
    };
    const html = renderToStaticMarkup(<MonthlyPriceLine {...single} />);
    expect(count(html, /조사 20일/g)).toBe(1);
  });
});

describe('C2 one-month gap filled by another variety', () => {
  const filled: MonthlyPriceLineProps = {
    meta: meta('KAMIS', '2025-06', '2025-08'),
    ariaLabel: '마늘 월평균 도매가격',
    unitLabel: '원/20kg',
    priceDays: { '2025-06': 20, '2025-07': 23, '2025-08': 21 },
    footnotes: ['2025-07: 햇깐마늘(대서) 가격으로 이었어요'],
    series: [
      {
        itemId: 'V07',
        name: '마늘 깐마늘(대서)(03)',
        slot: 0,
        points: [
          { ym: '2025-06', value: 185573, status: 'available' },
          { ym: '2025-07', value: 154400, status: 'available', note: '7월은 햇깐마늘(대서) 가격이에요', filledFrom: '햇깐마늘(대서)(04)' },
          { ym: '2025-08', value: 152080, status: 'available' },
        ],
      },
    ],
  };

  it('option: the solid line breaks at the filled month, a dashed overlay joins it, no extra legend', () => {
    const o = priceLineOption(filled) as {
      series: Array<{ name: string; data: unknown[]; lineStyle: { type?: string; color: string } }>;
      legend: { show: boolean };
    };
    expect(o.series).toHaveLength(2);
    expect((o.series[0]!.data as Array<{ value: number | null }>).map((d) => d.value)).toEqual([185573, null, 152080]);
    expect(o.series[1]!.data).toEqual([185573, 154400, 152080]);
    expect(o.series[1]!.lineStyle.type).toBe('dashed');
    expect(o.series[1]!.lineStyle.color).toBe(o.series[0]!.lineStyle.color);
    expect(o.legend.show).toBe(false);
  });

  it('table: real value, the variety it came from, its survey days, and the footnote', () => {
    const html = renderToStaticMarkup(<MonthlyPriceLine {...filled} />);
    expect(html).toContain('data-filled-from="햇깐마늘(대서)(04)"');
    expect(html).toContain('154,400원/20kg');
    expect(html).toContain('7월은 햇깐마늘(대서) 가격이에요 · 조사 23일');
    expect(html).toContain('2025-07: 햇깐마늘(대서) 가격으로 이었어요');
    expect(count(html, /data-filled-from/g)).toBe(1);
  });
});

// ---- C3 ----

const cell = (ym: string, indexPct: number | null, naReason: string | null = null): HeatmapCell => ({
  ym,
  month: Number(ym.slice(5)),
  shippingMonth: indexPct !== null,
  status: indexPct === null ? 'na' : 'available',
  indexPct,
  naReason,
});

const heatmap: PriceIndexHeatmapProps = {
  meta: meta('KAMIS', '2024-12', '2025-03'),
  ariaLabel: '딸기, 단감 월별 가격 지수 히트맵',
  testId: 'c3',
  breaks: [85, 95, 105, 115],
  rows: [
    { itemId: 'F01', name: '딸기', slot: 0, cells: [cell('2024-12', 84.9), cell('2025-01', 95), cell('2025-02', 115), cell('2025-03', null, '조사 가격 없음')] },
    { itemId: 'F08', name: '단감', slot: 1, cells: [cell('2024-12', 105), cell('2025-01', 94.9), cell('2025-02', null, '출하 기간 아님'), cell('2025-03', 100)] },
  ],
};

describe('C3 PriceIndexHeatmap', () => {
  const html = renderToStaticMarkup(<PriceIndexHeatmap {...heatmap} />);

  it('one cell per item × month with data-* values', () => {
    expect(count(html, /class="fa-heatmap__cell /g)).toBe(8);
    expect(count(html, /data-status="na"/g)).toBe(2);
  });

  it('colour steps from the raw value, lower bound inclusive; na hatched', () => {
    expect(html).toContain('fa-heatmap__cell fa-hm-0" title="2024-12 · 지수 84.9 (100 = 평년)"');
    expect(html).toContain('fa-heatmap__cell fa-hm-2" title="2025-01 · 지수 95 (100 = 평년)"');
    expect(html).toContain('fa-heatmap__cell fa-hm-4" title="2025-02 · 지수 115 (100 = 평년)"');
    expect(html).toContain('fa-heatmap__cell fa-hm-na" title="2025-03 · 조사 가격 없음"');
    expect(html).toContain('fa-heatmap__cell fa-hm-na" title="2025-02 · 출하 기간 아님"');
  });

  it('month header marks the year change; legend keeps the source note', () => {
    expect(html).toContain('>24.12<');
    expect(html).toContain('>25.1<');
    expect(html).toContain('빗금 = 가격 조사 없음 (KAMIS)');
  });

  it('HEATMAP_NOTE is exported for the page ⓘ, not drawn by the chart (data #81 A안)', () => {
    expect(HEATMAP_NOTE).toContain("브리핑 '제철' 배지는 도매시장 출하 물량 기준");
    expect(html).not.toContain('도매시장 출하 물량 기준');
  });
});

// ---- C4 ----

const bar = (itemId: string, name: string, slot: 0 | 1 | 2 | 3, value: number | null, extra: Partial<CompareBarItem> = {}): CompareBarItem => ({
  itemId,
  name,
  slot,
  value,
  status: value === null ? 'na' : 'available',
  naReason: value === null ? '거래 기간 부족' : null,
  period: { from: '2025-11', to: '2026-10' },
  ...extra,
});

const compare: CompareBarProps = {
  meta: meta('aT 공영도매시장 정산정보', '2025-11', '2026-10'),
  ariaLabel: '거래 성장률 비교',
  testId: 'c4',
  metric: 'growth_pct',
  unitLabel: '%',
  comparable: true,
  bars: [
    bar('V05', '고추', 0, null),
    bar('F01', '딸기', 1, 12.34),
    bar('F02', '참외', 2, -3.05),
    bar('F03', '수박', 3, 5, {
      evidence: { indicatorId: 'bs01', status: 'insufficient', naCode: 'insufficient_coverage', naReason: '근거 부족', coveragePct: 50, note: null },
    }),
  ],
};

describe('C4 CompareBar', () => {
  const o = compareBarOption(compare) as {
    yAxis: { data: string[]; inverse: boolean };
    series: Array<{ data: Array<{ value: number; itemStyle: { color: string }; label: { position: string; formatter: string } }> }>;
  };
  const data = o.series[0]!.data;

  it('keeps chip order (never sorted by value), first chip on top', () => {
    expect(o.yAxis.data).toEqual(['고추', '딸기', '참외', '수박']);
    expect(o.yAxis.inverse).toBe(true);
  });

  it('values with sign at the bar end; negative bar labelled on the left', () => {
    expect(data[1]!.label.formatter).toBe('+12.3%');
    expect(data[2]!.label.formatter).toBe('−3.1%');
    expect(data[2]!.label.position).toBe('left');
    expect(data[1]!.itemStyle.color).toBe('#4c8df6');
  });

  it('na and insufficient: no bar, text at that slot only', () => {
    expect(data[0]!.itemStyle.color).toBe('transparent');
    expect(data[0]!.label.formatter).toContain('데이터 없음 · 거래 기간 부족');
    expect(data[3]!.itemStyle.color).toBe('transparent');
    expect(data[3]!.label.formatter).toBe('{badge|N/A} {reason|근거 부족}');
    expect(barSlotText(compare.bars[1]!)).toBeNull();
  });

  it('axis keeps room for the value text on both sides and for slot text right of 0', () => {
    expect(barExtent([12.34, -3.05], true)).toEqual({ min: -10, max: 20, interval: 10 });
    expect(barExtent([12.34, -3.05], false)).toEqual({ min: -10, max: 20, interval: 10 });
    expect(barExtent([10, 20], false)).toEqual({ min: 0, max: 30, interval: 10 });
    const allNegative = barExtent([-20, -8], true); // slot text needs space right of 0
    expect(allNegative.min).toBeLessThan(-20);
    expect(allNegative.max).toBeGreaterThanOrEqual(-allNegative.min / 2);
    expect(barExtent([], true)).toEqual({ min: 0, max: 10, interval: 5 });
  });

  it('volatility is a level: no plus sign', () => {
    const cv = compareBarOption({ ...compare, metric: 'cv_pct' }) as typeof o;
    expect(cv.series[0]!.data[1]!.label.formatter).toBe('12.3%');
  });

  it('axis labels use the minus sign too', () => {
    const axis = (compareBarOption(compare) as unknown as { xAxis: { axisLabel: { formatter: (v: number) => string } } }).xAxis;
    expect(axis.axisLabel.formatter(-10)).toBe('−10%');
    expect(axis.axisLabel.formatter(0)).toBe('0%');
  });

  it('renders data-comparable and a table in chip order', () => {
    const html = renderToStaticMarkup(<CompareBar {...compare} comparable={false} />);
    expect(html).toContain('data-comparable="false"');
    expect(html.indexOf('data-item="V05"')).toBeLessThan(html.indexOf('data-item="F01"'));
    expect(html).toContain('data-item="V05" data-metric="growth_pct" data-status="na" data-value=""');
  });
});

// ---- C5 ----

const priceCells: HeatmapCell[] = Array.from({ length: 12 }, (_, i) => {
  const month = i + 1;
  const ym = month === 12 ? '2025-12' : `2026-${String(month).padStart(2, '0')}`;
  return month >= 6 && month <= 9 ? cell(ym, null, '출하 기간 아님') : cell(ym, 100 + month);
});

const season: SeasonalityCalendarProps = {
  meta: meta('KAMIS · 네이버 데이터랩', '2025-12', '2026-11'),
  ariaLabel: '딸기 계절성 달력',
  testId: 'c5',
  itemId: 'F01',
  name: '딸기',
  variant: 'calendar',
  interest: { status: 'pending' },
  shipping: { status: 'available', seasonType: 'seasonal', months: [12, 1, 2, 3, 4, 5], naReason: null },
  price: priceCells,
  breaks: [85, 95, 105, 115],
};

describe('C5 SeasonalityCalendar', () => {
  it('pending interest: no interest row; shipping across the year end; price row 12 cells', () => {
    const html = renderToStaticMarkup(<SeasonalityCalendar {...season} />);
    expect(html).not.toContain('data-row="interest"');
    expect(count(html, /data-shipping="true"/g)).toBe(6);
    expect(html).toContain('data-month="12" data-shipping="true"');
    expect(count(html, /data-row="price"/g)).toBe(1);
    expect(count(html, /data-ym="/g)).toBe(12);
    expect(count(html, /fa-hm-na/g)).toBeGreaterThanOrEqual(4); // 4 cells + legend swatch
    expect(html).toContain('title="2025-12 · 지수 112 (100 = 평년)"'); // tooltip carries the year
    expect(html).not.toContain('예년에 관심이 오르기 시작하는 주'); // legend item only with the interest row
  });

  it('interest available: brown cell with the week label in the onset month', () => {
    const html = renderToStaticMarkup(
      <SeasonalityCalendar
        {...season}
        interest={{ status: 'available', onsetWeek: 46, onsetMonth: 11, weekLabel: '셋째 주', onsetDate: '2026-11-12', basis: 'search' }}
      />,
    );
    expect(html).toContain('fa-season__cell fa-sc-onset');
    expect(html).toContain('data-month="11" data-onset="true">셋째 주');
    expect(html).toContain('11월 셋째 주쯤 (검색 기준)');
    expect(html).toContain('예년에 관심이 오르기 시작하는 주');
  });

  it('interest na (무·양파): one text cell, no hatching', () => {
    const html = renderToStaticMarkup(<SeasonalityCalendar {...season} interest={{ status: 'na', naReason: '예년 시작 주가 일정하지 않음' }} />);
    expect(html).toMatch(/<td class="fa-season__text" colSpan="12" title="예년 시작 주가 일정하지 않음" data-status="na">해마다 시작하는 때가 달라요<\/td>/);
  });

  it('shipping na (고추): dash and reason', () => {
    const html = renderToStaticMarkup(
      <SeasonalityCalendar {...season} shipping={{ status: 'na', seasonType: null, months: [], naReason: '출하 시즌 판단 불가' }} />,
    );
    expect(html).toContain('출하 시즌 판단 불가');
    expect(html).not.toContain('data-shipping="true"');
  });

  it('band: one row of 12, both colours half and half when months overlap, no price row', () => {
    const html = renderToStaticMarkup(
      <SeasonalityCalendar
        {...season}
        variant="band"
        price={null}
        interest={{ status: 'available', onsetWeek: 2, onsetMonth: 1, weekLabel: '둘째 주', onsetDate: '2026-01-08', basis: 'shopping' }}
      />,
    );
    expect(count(html, /class="fa-season__cell/g)).toBe(12);
    expect(html).toContain('fa-season__cell fa-sb-both');
    expect(html).not.toContain('data-row="price"');
    expect(html).toContain('관심이 오르기 시작하는 달');
    expect(html).not.toContain('fa-season__note');
  });

  it('band, interest na (무·양파): one grey line under the band, no interest-start cell (fe #64)', () => {
    const html = renderToStaticMarkup(
      <SeasonalityCalendar {...season} variant="band" price={null} interest={{ status: 'na', naReason: '예년 시작 주가 일정하지 않음' }} />,
    );
    expect(html).toContain('<p class="fa-season__note" title="예년 시작 주가 일정하지 않음" data-status="na">관심 시작: 해마다 시작하는 때가 달라요</p>');
    expect(html).not.toContain('data-onset="true"');
    expect(count(html, /data-shipping="true"/g)).toBe(6);
    expect(html).not.toContain('관심이 오르기 시작하는 달');
  });

  it('band, bare: no legend, caption or notes; cells and the 무·양파 line stay (fe #64)', () => {
    const notes = meta('KAMIS · 네이버 데이터랩', '2025-12', '2026-11', ['API 안내']);
    const html = renderToStaticMarkup(
      <SeasonalityCalendar
        {...season}
        meta={notes}
        variant="band"
        price={null}
        bare
        interest={{ status: 'available', onsetWeek: 2, onsetMonth: 1, weekLabel: '둘째 주', onsetDate: '2026-01-08', basis: 'shopping' }}
      />,
    );
    expect(count(html, /class="fa-season__cell/g)).toBe(12);
    expect(html).toContain('data-testid="c5"');
    expect(html).not.toContain('fa-legend');
    expect(html).not.toContain('<figcaption');
    expect(html).not.toContain('API 안내');
    const na = renderToStaticMarkup(
      <SeasonalityCalendar {...season} variant="band" price={null} bare interest={{ status: 'na', naReason: '예년 시작 주가 일정하지 않음' }} />,
    );
    expect(na).toContain('관심 시작: 해마다 시작하는 때가 달라요');
    expect(na).not.toContain('fa-legend');
  });

  it('bare is ignored for the calendar', () => {
    const html = renderToStaticMarkup(<SeasonalityCalendar {...season} bare />);
    expect(html).toContain('<figcaption');
    expect(html).toContain('fa-legend');
  });

  it('SeasonBandLegend: always the three band items and one caption, same text as a single band', () => {
    const m = meta('KAMIS · 네이버 데이터랩', '2025-12', '2026-11', ['API 안내']);
    const html = renderToStaticMarkup(<SeasonBandLegend meta={m} testId="report-band-legend" />);
    expect(html).toContain('data-testid="report-band-legend"');
    expect(count(html, /class="fa-legend__item"/g)).toBe(3);
    expect(html).toContain('출하되는 달');
    expect(html).toContain('관심이 오르기 시작하는 달');
    expect(html).toContain('둘 다');
    expect(html).toContain('KAMIS · 네이버 데이터랩 · 2025-12 ~ 2026-11 · 기준일 2026-12-02');
    expect(html).toContain('API 안내');
    const single = renderToStaticMarkup(
      <SeasonalityCalendar
        {...season}
        meta={m}
        variant="band"
        price={null}
        interest={{ status: 'available', onsetWeek: 2, onsetMonth: 1, weekLabel: '둘째 주', onsetDate: '2026-01-08', basis: 'shopping' }}
      />,
    );
    expect(single).toContain('<figcaption class="fa-chart__caption">KAMIS · 네이버 데이터랩 · 2025-12 ~ 2026-11 · 기준일 2026-12-02</figcaption>');
  });
});

describe('escapeHtml', () => {
  it('escapes API text placed in tooltip HTML', () => {
    expect(escapeHtml('<b>"A&B"</b>')).toBe('&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;');
  });
});
