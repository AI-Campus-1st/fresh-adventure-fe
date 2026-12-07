/**
 * fresh-adventure — Concept Prototype v2: synthetic dataset (16 representative items).
 *
 * SYNTHETIC DATA ONLY. Every number below is illustrative and is NOT an analysis result.
 * No NAVER DataLab, KOSIS, or KAMIS values are used. Values were typed by hand to make the
 * screens readable; the monthly price series is generated from a fixed formula at load time.
 *
 * Field meanings (display only):
 *   marketGrowth  시장 성장률 (최근 12개월, %), null = 값 없음
 *   relInterest   작년 대비 상대 관심 증가율 (16개 품목 중앙값 대비, %) — 화면 기본 값
 *   yoyInterest   작년 대비 관심 증가율 (원래 값, %) — [근거 보기]에만 표시
 *   volatility    가격 변동성 (24개월 변동계수, %)
 *   peak / prep   성수기 월 / 준비 시작 월
 */
window.FA_DATA = (function () {
  var meta = {
    label: 'Concept Prototype v2 — Synthetic Data Only',
    dataAsOf: '2026-10',
    briefingWeek: '2026-12-07 (월)',
    marketPeriod: '2025-11 ~ 2026-10 (12개월)',
    interestPeriod: '2026-08 ~ 2026-10 (3개월)',
    interestMedianYoY: -36.0
  };

  var items = [
    // 과일 8
    { id: 'strawberry', name: '딸기', group: '과일', grade: 'B', marketGrowth: 4.2, relInterest: 5.1, yoyInterest: -32.7, volatility: 21.4, base: 14800, peak: [12, 1, 2, 3, 4, 5], prep: [11] },
    { id: 'watermelon', name: '수박', group: '과일', grade: 'D', marketGrowth: -1.8, relInterest: -12.4, yoyInterest: -43.9, volatility: 26.0, base: 2600, peak: [5, 6, 7, 8], prep: [4] },
    { id: 'melon', name: '참외', group: '과일', grade: 'C', marketGrowth: 1.5, relInterest: -8.2, yoyInterest: -41.2, volatility: 19.8, base: 9200, peak: [3, 4, 5, 6, 7], prep: [2] },
    { id: 'apple', name: '사과', group: '과일', grade: 'C', marketGrowth: 2.6, relInterest: -2.0, yoyInterest: -37.3, volatility: 14.1, base: 7600, peak: [9, 10, 11, 12], prep: [8] },
    { id: 'grape', name: '포도', group: '과일', grade: 'C', marketGrowth: 3.1, relInterest: 1.1, yoyInterest: -35.3, volatility: 17.5, base: 11200, peak: [8, 9, 10], prep: [7] },
    { id: 'tangerine', name: '감귤', group: '과일', grade: 'A', marketGrowth: 5.4, relInterest: 7.8, yoyInterest: -31.0, volatility: 12.9, base: 4300, peak: [11, 12, 1, 2], prep: [10] },
    { id: 'peach', name: '복숭아', group: '과일', grade: 'D', marketGrowth: -0.6, relInterest: -6.5, yoyInterest: -40.2, volatility: 22.7, base: 8900, peak: [7, 8, 9], prep: [6] },
    { id: 'persimmon', name: '단감', group: '과일', grade: 'A', marketGrowth: 6.8, relInterest: 12.3, yoyInterest: -28.1, volatility: 15.6, base: 5100, peak: [10, 11, 12], prep: [9] },
    // 채소 8
    { id: 'cabbage', name: '배추', group: '채소', grade: 'C', marketGrowth: 2.2, relInterest: 4.0, yoyInterest: -33.4, volatility: 31.2, base: 3100, peak: [11, 12, 1], prep: [10] },
    { id: 'minari', name: '미나리', group: '채소', grade: 'C', marketGrowth: 1.2, relInterest: 2.4, yoyInterest: -34.5, volatility: 18.3, base: 9800, peak: [2, 3, 4], prep: [1] },
    { id: 'radish', name: '무', group: '채소', grade: 'C', marketGrowth: 3.6, relInterest: -1.5, yoyInterest: -37.0, volatility: 24.4, base: 1700, peak: [11, 12, 1], prep: [10] },
    { id: 'potato', name: '감자', group: '채소', grade: 'B', marketGrowth: 2.4, relInterest: 9.6, yoyInterest: -29.9, volatility: 16.2, base: 3900, peak: [6, 7, 8], prep: [5] },
    { id: 'onion', name: '양파', group: '채소', grade: 'B', marketGrowth: 8.6, relInterest: 2.1, yoyInterest: -34.7, volatility: 20.5, base: 2200, peak: [4, 5, 6], prep: [3] },
    { id: 'greenonion', name: '대파', group: '채소', grade: 'D', marketGrowth: -2.4, relInterest: -9.8, yoyInterest: -42.3, volatility: 28.9, base: 3600, peak: [], prep: [], priceGap: '2026-03 ~ 2026-05 가격 결측 (3개월)' },
    { id: 'garlic', name: '마늘', group: '채소', grade: 'A', marketGrowth: 9.2, relInterest: 14.7, yoyInterest: -26.6, volatility: 13.4, base: 12500, peak: [6, 7, 8], prep: [5] },
    { id: 'pepper', name: '고추', group: '채소', grade: 'N/A', marketGrowth: null, relInterest: 11.0, yoyInterest: -29.0, volatility: 19.1, base: 21000, peak: [8, 9, 10], prep: [7], naReason: '시장 성장률 값 없음 — 이 기간 시장 데이터가 수집되지 않음' }
  ];

  // 관심 급상승 (시연용): 예년 같은 주 대비 배수
  var surge = { greenonion: 2.8, apple: 2.2, grape: 1.9 };
  // 최근 8주: 예년 같은 주 대비 관심 배수 (1.0 = 예년과 같음). 시연용 합성 값.
  var surgeWeeks = ['10/19', '10/26', '11/02', '11/09', '11/16', '11/23', '11/30', '12/07'];
  items.forEach(function (it, n) {
    it.surge = surge[it.id] || null;
    if (!it.surge) return;
    it.surgeWeeks = surgeWeeks.map(function (w, i) {
      var t = Math.pow(i / 7, 2.2);
      var v = 1 + (it.surge - 1) * t + 0.06 * Math.sin((i + 2) * (n + 1));
      return { week: w, ratio: Math.round((i === 7 ? it.surge : v) * 10) / 10 };
    });
    it.surgeSince = surgeWeeks[5];
  });

  // 24 months: 2024-11 .. 2026-10
  var months = [];
  for (var k = 0; k < 24; k++) {
    var y = 2024 + Math.floor((10 + k) / 12), m = ((10 + k) % 12) + 1;
    months.push(y + '-' + (m < 10 ? '0' : '') + m);
  }

  // Synthetic monthly price (원/kg): cheaper in peak months, gentle trend, small fixed wobble.
  items.forEach(function (it, n) {
    it.price = months.map(function (mm, i) {
      var mon = +mm.slice(5);
      var inPeak = it.peak.indexOf(mon) >= 0;
      var trend = 1 + (it.marketGrowth || 0) / 100 * (i / 24);
      var wobble = 1 + 0.035 * Math.sin((i + 1) * (n + 2) * 0.9);
      var v = it.base * (inPeak ? 0.86 : 1.06) * trend * wobble;
      if (it.priceGap && (mm >= '2026-03' && mm <= '2026-05')) return null;
      return Math.round(v / 10) * 10;
    });
    it.priceLatest = it.price[23];
    it.concerns = [];
    if (it.volatility >= 25) it.concerns.push('가격 변동성이 높아 공급 조건 확인 필요');
    if (it.marketGrowth !== null && it.marketGrowth < 0) it.concerns.push('시장 성장률이 마이너스');
    if (it.relInterest < 0) it.concerns.push('관심이 다른 품목보다 낮음');
    if (it.priceGap) it.concerns.push(it.priceGap);
    if (it.naReason) it.concerns.push(it.naReason);
    it.needs = ['공급처 견적·물량 확인'];
    if (it.peak.length) it.needs.push('성수기 ' + it.peak[0] + '월 전 산지 일정 확인');
  });

  return { meta: meta, months: months, items: items };
})();
