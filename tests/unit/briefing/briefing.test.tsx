// AI 소싱 briefing (DESIGN v0.7.1 §14.1, PRD §3): display text, card order, empty signal, detail tab notes, chips.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { BRIEFING_EXAMPLE } from '../../../src/features/briefing/briefingExample';
import { BriefingZone } from '../../../src/features/briefing/BriefingZone';
import { monthSpan, shippingMonthsText, weekLabel, weeksAheadText, weekSpan } from '../../../src/features/briefing/format';
import { chipQuestions, EMPTY_SIGNAL, questionsFor, SURGE_NOT_COMPUTED } from '../../../src/features/briefing/signals';
import { SignalDetail } from '../../../src/features/briefing/SignalDetail';
import type { BriefingData } from '../../../src/services/api/briefingTypes';

const b = BRIEFING_EXAMPLE.data;
const noop = () => {};

describe('briefing format (PRD §3)', () => {
  it('shows weekly spans from week start dates, ending 6 days after the last start', () => {
    expect(weekSpan({ from: '2026-11-30', to: '2026-12-07' })).toBe('11/30~12/13 (2주)');
    expect(weekSpan({ from: '2026-10-12', to: '2026-10-19' })).toBe('10/12~10/25 (2주)');
    expect(weekLabel('2026-12-07')).toBe('12/7(월)');
  });

  it('shows monthly spans in the PRD form', () => {
    expect(monthSpan({ from: '2026-08', to: '2026-10' })).toBe('2026년 8~10월');
    expect(monthSpan({ from: '2025-11', to: '2026-10' })).toBe('2025년 11월~2026년 10월');
  });

  it('says 지금 준비 within 4 weeks and n주 뒤 시작 after', () => {
    expect(weeksAheadText(4)).toBe('지금 준비');
    expect(weeksAheadText(6)).toBe('6주 뒤 시작');
  });

  it('writes shipping months, year-round, and the na reason', () => {
    expect(shippingMonthsText({ season_type: 'seasonal', basis: 'kamis', shipping_from: 3, shipping_to: 8, na_reason: null })).toBe(
      '3~8월 · KAMIS 가격 조사 월 기준',
    );
    expect(shippingMonthsText({ season_type: 'year_round', basis: 'settlement', shipping_from: null, shipping_to: null, na_reason: null })).toBe(
      '연중 출하',
    );
    expect(shippingMonthsText({ season_type: null, basis: null, shipping_from: null, shipping_to: null, na_reason: '판단 안 함' })).toBe('판단 안 함');
  });
});

describe('BriefingZone', () => {
  const html = renderToStaticMarkup(<BriefingZone briefing={b} isExample open={null} onOpen={noop} />);

  it('marks the example data', () => {
    expect(html).toContain('예시 데이터');
    expect(html).toContain('12/7(월) 기준');
  });

  it('shows the three cards in the fixed order: surge, season, growth', () => {
    const order = ['관심 급상승', '곧 찾는 시기', '거래·관심 동시 성장'].map((t) => html.indexOf(`${t}</h3>`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
  });

  it('keeps an empty card with the PRD empty-signal copy instead of hiding it', () => {
    expect(html).toContain(EMPTY_SIGNAL);
  });

  it('shows card values as delivered and keeps boundary and low-volume notes off the card face', () => {
    expect(html).toContain('거래 +9.5% · 관심 +34.5%');
    expect(html).toContain('6주 뒤 시작');
    expect(html).not.toContain('경계 품목');
    expect(html).not.toContain('흔들릴 수 있어요');
  });

  it('shows the surge multiple and the season badge when the API returns them', () => {
    const withSurge: BriefingData = {
      ...b,
      interest_surge: {
        ...b.interest_surge,
        status: 'available',
        items: [{ item_id: 'F06', item_name_ko: '감귤', rank: 1, multiple: 2.21, boundary: false, season_badge: 'in_season', caution: false }],
      },
    };
    const h = renderToStaticMarkup(<BriefingZone briefing={withSurge} isExample={false} open={null} onOpen={noop} />);
    expect(h).toContain('×2.2');
    expect(h).toContain('제철');
    expect(h).not.toContain('예시 데이터');
  });
});

describe('BriefingZone na', () => {
  it('shows the API na_reason on the card when a signal was not computed, and the PRD copy when none is sent', () => {
    const na = (reason: string | null): BriefingData => ({ ...b, interest_surge: { ...b.interest_surge, status: 'na', na_reason: reason, items: [] } });
    const h1 = renderToStaticMarkup(<BriefingZone briefing={na('비교할 품목이 9개뿐이라 계산하지 않았어요')} isExample={false} open={null} onOpen={noop} />);
    expect(h1).toContain('비교할 품목이 9개뿐이라 계산하지 않았어요');
    const h2 = renderToStaticMarkup(<BriefingZone briefing={na(null)} isExample={false} open={null} onOpen={noop} />);
    expect(h2).toContain(SURGE_NOT_COMPUTED);
  });
});

describe('SignalDetail', () => {
  it('shows the low-volume note for a surge item with caution, in the detail only', () => {
    const withCaution: BriefingData = {
      ...b,
      interest_surge: {
        ...b.interest_surge,
        status: 'available',
        items: [{ item_id: 'V02', item_name_ko: '미나리', rank: 1, multiple: 1.8, boundary: false, season_badge: null, caution: true }],
      },
    };
    const d = renderToStaticMarkup(<SignalDetail briefing={withCaution} open="interest_surge" onTab={noop} onClose={noop} />);
    expect(d).toContain('관심도가 평소보다 낮은 시기와 비교해서 값이 크게 흔들릴 수 있어요');
    const card = renderToStaticMarkup(<BriefingZone briefing={withCaution} isExample={false} open={null} onOpen={noop} />);
    expect(card).not.toContain('흔들릴 수 있어요');
  });

  it('shows the na_reason in a detail tab when that signal was not computed', () => {
    const na: BriefingData = { ...b, upcoming_season: { ...b.upcoming_season, status: 'na', na_reason: 'MK02 자료가 없어 계산하지 않았어요', items: [] } };
    const h = renderToStaticMarkup(<SignalDetail briefing={na} open="upcoming_season" onTab={noop} onClose={noop} />);
    expect(h).toContain('MK02 자료가 없어 계산하지 않았어요');
    expect(h).not.toContain('이번 주에는 이 조건에 맞는 품목이 없어요.');
  });

  it('puts the boundary item, low-volume note and the item that cannot be judged in the growth tab', () => {
    const h = renderToStaticMarkup(<SignalDetail briefing={b} open="growth_with_interest" onTab={noop} onClose={noop} />);
    expect(h).toContain('경계 품목 · 값이 0에 가까워 다음 계산에서 바뀔 수 있어요');
    expect(h).toContain('관심도가 평소보다 낮은 시기와 비교해서 값이 크게 흔들릴 수 있어요');
    expect(h).toContain('판단할 수 없는 품목 · 건고추는');
    expect(h).toContain('2025년 11월~2026년 10월');
    expect(h).toContain('href="#/intel/V05"');
  });

  it('shows shipping months only in the season tab', () => {
    const h = renderToStaticMarkup(<SignalDetail briefing={b} open="upcoming_season" onTab={noop} onClose={noop} />);
    expect(h).toContain('출하 시기: 연중 출하');
    expect(h).toContain('출하 시기: 3~8월');
  });

  it('lists four tabs including 확인 사항', () => {
    const h = renderToStaticMarkup(<SignalDetail briefing={b} open="evidence_gap" onTab={noop} onClose={noop} />);
    for (const t of ['관심 급상승', '곧 찾는 시기', '거래·관심 동시 성장', '확인 사항']) expect(h).toContain(`>${t}</button>`);
    expect(h).toContain('고추');
  });
});

describe('question chips', () => {
  it('offers one question per card plus the shipping question when closed', () => {
    const qs = chipQuestions(null, b);
    expect(qs).toHaveLength(4);
    expect(qs.at(-1)).toBe('지금 출하 중인 과일 보여 줘');
  });

  it('names the boundary item with the right particle', () => {
    expect(questionsFor('growth_with_interest', b)).toContain('무가 경계 품목인 이유를 알려 줘');
  });
});
