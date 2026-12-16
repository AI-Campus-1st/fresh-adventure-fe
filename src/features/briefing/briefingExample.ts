// EXAMPLE briefing shown until GET /v1/briefing exists (decided by 지혜인, 2026-12-15: "B안"). Every value is a
// calculation result already recorded in the indicator documents; no value is made up, and nothing is computed here.
// Signals come from different reference points, which the screen states next to the example tag.
//
//   interest_surge        mart mk_weekly_surge (zip v4, reference week 2026-12-07): no item selected → empty
//   upcoming_season       MARKETING_ANALYTICS v0.11 §5.2.2 "Result as of 2026-12-08": 미나리 ~6 weeks, 참외 ~11 weeks;
//                         onset weeks from §11.3 of the evidence; shipping months from GET /v1/items (BS02)
//   growth_with_interest  selection, boundary and low-volume notes from MARKETING_ANALYTICS §5.1 "2026-08–10 result";
//                         market growth from the BS01 mart and relative interest from the MK01 mart
//                         (mk01_interest.interest_growth_yoy_rel_pct, zip v4), so the values match 상품 인텔리전스
//                         (fe #46 review, 선진: the evidence document §7.3 rounds its inputs and is 0.1 pp lower);
//                         고추 reason from GET /v1/items/V08/market
//   evidence_gap          MARKETING_ANALYTICS §5.2.3 "Current result" (DQ01 --as-of 2026-12-09)
import type { BriefingBody } from '../../services/api/briefingTypes';

export const BRIEFING_EXAMPLE: BriefingBody = {
  data: {
    reference_week: '2026-12-07',
    summary: '이번 주는 다른 품목보다 관심이 갑자기 늘어난 품목이 없어요. 양파·미나리·무는 거래와 관심이 함께 늘고 있어요.',
    interest_surge: {
      signal_id: 'interest_surge',
      rule_version: 'MARKETING_ANALYTICS v0.11 §5.2.1',
      status: 'empty',
      na_reason: null,
      reference_weeks: { from: '2026-11-30', to: '2026-12-07' },
      items: [],
    },
    upcoming_season: {
      signal_id: 'upcoming_season',
      rule_version: 'MARKETING_ANALYTICS v0.11 §5.2.2',
      status: 'available',
      na_reason: null,
      reference_week: '2026-12-07',
      items: [
        {
          item_id: 'V02',
          item_name_ko: '미나리',
          rank: 1,
          weeks_ahead: 6,
          onset_week: 4,
          onset_basis: 'shopping',
          shipping: { season_type: 'year_round', basis: 'settlement', shipping_from: null, shipping_to: null, na_reason: null },
        },
        {
          item_id: 'F03',
          item_name_ko: '참외',
          rank: 2,
          weeks_ahead: 11,
          onset_week: 9,
          onset_basis: 'shopping',
          shipping: { season_type: 'seasonal', basis: 'kamis', shipping_from: 3, shipping_to: 8, na_reason: null },
        },
      ],
    },
    growth_with_interest: {
      signal_id: 'growth_with_interest',
      rule_version: 'MARKETING_ANALYTICS v0.11 §5.1',
      status: 'available',
      na_reason: null,
      market_period: { from: '2025-11', to: '2026-10' },
      interest_period: { from: '2026-08', to: '2026-10' },
      items: [
        { item_id: 'V05', item_name_ko: '양파', rank: 1, market_growth_pct: 9.5, rel_interest_growth_pct: 34.5, boundary: false, caution: false },
        { item_id: 'V02', item_name_ko: '미나리', rank: 2, market_growth_pct: 3.5, rel_interest_growth_pct: 6.1, boundary: false, caution: true },
        { item_id: 'V03', item_name_ko: '무', rank: 3, market_growth_pct: 2.5, rel_interest_growth_pct: 3.3, boundary: true, caution: false },
      ],
      not_judged: [
        {
          item_id: 'V08',
          item_name_ko: '고추',
          market_growth_pct: null,
          rel_interest_growth_pct: 23.2,
          na_reason: '건고추는 도매시장 경유 거래가 적어(연 약 540톤) 시장 규모를 나타내지 못함',
        },
      ],
    },
    evidence_gap: {
      signal_id: 'evidence_gap',
      rule_version: 'MARKETING_ANALYTICS v0.11 §5.2.3',
      status: 'available',
      na_reason: null,
      items: [
        { item_id: 'V08', item_name_ko: '고추', rule: 2, missing: '거래·관심 동시 성장: 시장 성장률 값이 없어 판단할 수 없어요' },
        { item_id: 'V02', item_name_ko: '미나리', rule: 1, missing: '거래·관심 동시 성장: 관심도 근거가 일부예요(저검색량)' },
      ],
    },
  },
  meta: {
    as_of: null,
    sources: ['MARKETING_ANALYTICS v0.11 §5 (기록된 계산 결과)', 'BS01·MK01·mk_weekly_surge 마트 (zip v4)'],
    notes: ['예시 데이터: 브리핑 API 준비 전'],
  },
};
