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
 *   peak / prep   합성 가격·관심 값을 만들 때만 쓰는 내부 값 (화면에는 ship·onset을 씀, fe #19)
 *   surge         관심 급상승 배수: 다른 품목 대비 관심의 최근 2주 평균 ÷ 직전 12주 평균 (시연용 합성 값).
 *                 1.6 이상이고 저검색량이 아니면 이 필드가 있어요 (MARKETING_ANALYTICS v0.8 §5.2.1)
 *   onset         예년 상승 시작 주 (ISO 주) · basis 쇼핑/검색 — MARKETING_ANALYTICS v0.8 §3 결과(공개 문서)
 *   ship          출하 시즌 (BUSINESS_ANALYTICS §4.10 결과, 공개 문서): 배지 '제철'·'제철 끝물'과 [근거 보기] 출하 시기
 */
window.FA_DATA = (function () {
  var meta = {
    label: 'Concept Prototype v2 — Synthetic Data Only',
    dataAsOf: '2026-10',
    briefingWeek: '2026-12-07 (월)',
    briefingMonth: 12,
    briefingIsoWeek: 50,                 // 2026-12-07 = ISO 50주
    surgeRefWeeks: '11/23~12/6',         // 최근 다 끝난 2주 (12/7 주는 아직 진행 중)
    marketPeriod: '2025-11 ~ 2026-10 (12개월)',
    interestPeriod: '2026-08 ~ 2026-10 (3개월)',
    interestMedianYoY: -36.9            // MK01 마트 중앙값 (2026-08~10)
  };

  // 12/18 시연(fe #46, 이선진 요청): 배추·양파·감자의 marketGrowth·relInterest·yoyInterest·volatility는 React 화면과 같은
  // 마트 값(zip v4: bs01_market_growth, mk01_interest, bs02_price_volatility)이에요. 등급과 나머지 품목은 가상 값이에요.
  // 최근 12개월 도매 거래량 합계 (톤, bs01_market_growth.recent_12m_tonnes, 2025-11~2026-10): 시연 품목만
  var realVolume12 = { cabbage: 293575, potato: 201279, onion: 515995 };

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
    { id: 'cabbage', name: '배추', group: '채소', grade: 'C', marketGrowth: -0.9, relInterest: 8.3, yoyInterest: -31.7, volatility: 28.5, base: 3100, peak: [11, 12, 1], prep: [10] },
    { id: 'minari', name: '미나리', group: '채소', grade: 'C', marketGrowth: 1.2, relInterest: 2.4, yoyInterest: -34.5, volatility: 18.3, base: 9800, peak: [2, 3, 4], prep: [1] },
    { id: 'radish', name: '무', group: '채소', grade: 'C', marketGrowth: 3.6, relInterest: -1.5, yoyInterest: -37.0, volatility: 24.4, base: 1700, peak: [11, 12, 1], prep: [10] },
    { id: 'potato', name: '감자', group: '채소', grade: 'B', marketGrowth: -0.1, relInterest: 1.2, yoyInterest: -36.1, volatility: 17.2, base: 3900, peak: [6, 7, 8], prep: [5] },
    { id: 'onion', name: '양파', group: '채소', grade: 'B', marketGrowth: 9.5, relInterest: 34.5, yoyInterest: -15.2, volatility: 18.2, base: 2200, peak: [4, 5, 6], prep: [3] },
    { id: 'greenonion', name: '대파', group: '채소', grade: 'D', marketGrowth: -2.4, relInterest: -9.8, yoyInterest: -42.3, volatility: 28.9, base: 3600, peak: [], prep: [], priceGap: '2026-03 ~ 2026-05 가격 결측 (3개월)' },
    { id: 'garlic', name: '마늘', group: '채소', grade: 'A', marketGrowth: 9.2, relInterest: 14.7, yoyInterest: -26.6, volatility: 13.4, base: 12500, peak: [6, 7, 8], prep: [5] },
    { id: 'pepper', name: '고추', group: '채소', grade: 'N/A', marketGrowth: null, relInterest: 11.0, yoyInterest: -29.0, volatility: 19.1, base: 21000, peak: [8, 9, 10], prep: [7], naReason: '시장 성장률 값 없음 — 이 기간 시장 데이터가 수집되지 않음' }
  ];

  // 관심 급상승 (시연용 합성 값): 다른 품목 대비 관심의 최근 2주 ÷ 직전 12주. 주별 값·예년 평균 같은 중간 값은 두지 않아요.
  // 1.6배 이상만 후보, 저검색량(직전 12주가 그 앞 52주 평균의 25% 미만)은 제외 (MARKETING_ANALYTICS v0.8 §5.2.1)
  var surgeRaw = { tangerine: 2.2, greenonion: 1.9, apple: 1.65, watermelon: 1.8 };
  var surgeCaution = { watermelon: true };
  var surgeExcluded = [];
  items.forEach(function (it) {
    var r = surgeRaw[it.id];
    it.surge = r && r >= 1.6 && !surgeCaution[it.id] ? r : null;
    if (r && r >= 1.6 && surgeCaution[it.id]) surgeExcluded.push({ name: it.name, ratio: r, reason: '저검색량 — 직전 12주 관심이 평소보다 낮아 배수가 크게 흔들릴 수 있어요' });
  });
  meta.surgeExcluded = surgeExcluded;

  // 예년 상승 시작 주 (MARKETING_ANALYTICS v0.8 §3 · 근거 문서 §11.3·§11.6). null = 예년 시작 주가 일정하지 않음
  var onset = { strawberry: [43, '쇼핑'], watermelon: [17, '쇼핑'], melon: [9, '쇼핑'], apple: [35, '쇼핑'], grape: [31, '쇼핑'],
    tangerine: [40, '쇼핑'], peach: [22, '쇼핑'], persimmon: [37, '검색'], cabbage: [32, '쇼핑'], minari: [4, '쇼핑'], radish: null,
    potato: [11, '쇼핑'], onion: null, greenonion: [41, '쇼핑'], garlic: [18, '검색'], pepper: [31, '쇼핑'] };
  // 출하 시즌 (BUSINESS_ANALYTICS §4.10): [시작 월, 끝 월, 근거] · 'year' = 연중 출하 · 'na' = 판단하지 않음
  var ship = { strawberry: [12, 5, 'kamis'], watermelon: [5, 7, 'settlement'], melon: [3, 8, 'kamis'], apple: 'year', grape: [7, 10, 'kamis'],
    tangerine: [10, 2, 'kamis'], peach: [7, 9, 'kamis'], persimmon: [10, 2, 'kamis'], cabbage: 'year', minari: 'year', radish: 'year',
    potato: 'year', onion: 'year', greenonion: 'year', garlic: 'year', pepper: 'na' };
  // BS02 주의 표시 (BUSINESS_ANALYTICS §4.6: 관측 10개월 미만). 값은 그대로 두고 문구만 붙임
  var bs02Caution = { persimmon: '관측 8개월 (10개월 미만)', peach: '관측 6개월 (10개월 미만)', grape: '관측 8개월 (10개월 미만)' };
  items.forEach(function (it) {
    it.bs02Caution = bs02Caution[it.id] || null;
    var o = onset[it.id];
    it.onset = o ? { week: o[0], basis: o[1] } : null;
    var s = ship[it.id];
    it.ship = s === 'year' ? { type: 'year' } : s === 'na'
      ? { type: 'na', reason: '건조·저장 품목이라 출하 시즌을 판단하지 않음' }
      : { type: 'season', start: s[0], end: s[1], basis: s[2] };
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
    if (it.ship.type === 'season') it.needs.push('출하 시작(' + it.ship.start + '월) 전 산지 일정 확인');
  });

  // ---- 상품 인텔리전스용 합성 값 (12/8): 거래량·관심 시계열, 계절 지수, 키워드, 근거 문서 ----
  var sources = [
    { id: 'trade', name: '도매시장 거래량', status: '후보 (미연동)' },
    { id: 'interest', name: 'NAVER 데이터랩', status: '후보 (미연동, 약관 검증 전)' },
    { id: 'price', name: 'KAMIS 가격', status: '후보 (미연동)' }
  ];
  var volume = { strawberry: 3100, watermelon: 5200, melon: 2400, apple: 6800, grape: 2900, tangerine: 7400, peach: 3300, persimmon: 2600,
    cabbage: 9800, minari: 700, radish: 8300, potato: 6100, onion: 11200, greenonion: 4700, garlic: 2300, pepper: 1500 };
  var keywords = {
    strawberry: ['설향 딸기', '딸기 케이크', '킹스베리'], watermelon: ['애플수박', '수박 화채', '조각 수박'], melon: ['성주 참외', '참외 장아찌', '꿀참외'],
    apple: ['부사 사과', '사과 선물세트', '못난이 사과'], grape: ['샤인머스캣', '캠벨 포도', '씨없는 포도'], tangerine: ['제주 감귤', '귤 한 박스', '타이벡 감귤'],
    peach: ['딱딱이 복숭아', '천도복숭아', '황도'], persimmon: ['부유 단감', '단감 1박스', '감말랭이'], cabbage: ['절임배추', '김장 배추', '알배추'],
    minari: ['청도 미나리', '미나리 삼겹살', '돌미나리'], radish: ['김장 무', '동치미 무', '무 생채'], potato: ['햇감자', '분이 감자', '감자 샐러드'],
    onion: ['햇양파', '양파 장아찌', '자색 양파'], greenonion: ['대파 가격', '대파 손질', '쪽파'], garlic: ['햇마늘', '깐마늘', '흑마늘'], pepper: ['청양고추', '고춧가루', '꽈리고추']
  };
  items.forEach(function (it, n) {
    var hasPeak = it.peak.length > 0;
    var amp = hasPeak ? 0.18 + (n % 4) * 0.04 : 0.02;
    var seasonOf = function (mon) {
      if (it.peak.indexOf(mon) >= 0) return 1 + amp;
      if (it.prep.indexOf(mon) >= 0) return 1 + amp * 0.4;
      return 1 - amp * 0.35;
    };
    // 월별 계절 지수 (100 = 평균)
    var raw = []; for (var m = 1; m <= 12; m++) raw.push(seasonOf(m) * (1 + 0.012 * Math.sin(m * (n + 3))));
    var mean = raw.reduce(function (a, b) { return a + b; }, 0) / 12;
    it.seasonalIndex = raw.map(function (v) { return Math.round(v / mean * 1000) / 10; });
    it.seasonality = Math.round((Math.max.apply(null, it.seasonalIndex) - Math.min.apply(null, it.seasonalIndex)) / 200 * 100) / 100;
    // 도매 거래량 (톤/월): 같은 달끼리 1년 뒤 = (1 + 거래 성장) 이 되도록
    var g = it.marketGrowth === null ? null : it.marketGrowth / 100;
    it.market = months.map(function (mm, i) {
      if (g === null) return null;
      var mon = +mm.slice(5);
      return Math.round(volume[it.id] * seasonOf(mon) * Math.pow(1 + g, i / 12) * (1 + 0.02 * Math.sin((i + 1) * (n + 1))));
    });
    // 관심 지수 (0–100 상대 값): 최근 3개월 / 작년 같은 3개월 = 1 + 작년 대비 관심 증가율
    var r = 1 + it.yoyInterest / 100;
    var iv = months.map(function (mm, i) {
      var mon = +mm.slice(5);
      var f = i <= 11 ? 1 : i >= 21 ? r : 1 + (r - 1) * (i - 11) / 10;
      var bump = it.surge && i >= 22 ? 1 + (it.surge - 1) * 0.25 : 1;
      return seasonOf(mon) * f * bump * (1 + 0.025 * Math.sin((i + 2) * (n + 2)));
    });
    var top = Math.max.apply(null, iv);
    it.interest = iv.map(function (v) { return Math.round(v / top * 1000) / 10; });
    var avg = function (arr, a, b) { var t = 0, c = 0; for (var k = a; k <= b; k++) if (arr[k] !== null) { t += arr[k]; c++; } return c ? t / c : null; };
    it.interestLatest = Math.round(avg(it.interest, 21, 23) * 10) / 10;
    it.momentum = Math.round((avg(it.interest, 21, 23) / avg(it.interest, 18, 20) - 1) * 1000) / 10;
    // 12/18 시연 (fe #47, 이선진 요청): 배추·양파·감자는 최근 12개월 합계를 마트 값(bs01_market_growth.recent_12m_tonnes)에
    // 맞춰요. 24개월 전체에 같은 배율을 곱해 모양과 거래 성장률은 그대로 두고, 반올림 차이는 마지막 달에서 맞춰요.
    if (g !== null && realVolume12[it.id]) {
      var synth = it.market.slice(12).reduce(function (a, b) { return a + b; }, 0);
      var k = realVolume12[it.id] / synth;
      it.market = it.market.map(function (v) { return Math.round(v * k); });
      var diff = realVolume12[it.id] - it.market.slice(12).reduce(function (a, b) { return a + b; }, 0);
      it.market[23] += diff;
    }
    it.volumeLast12 = g === null ? null : it.market.slice(12).reduce(function (a, b) { return a + b; }, 0);
    var p3 = avg(it.price, 21, 23), p3y = avg(it.price, 9, 11);
    it.price3 = p3 === null ? null : Math.round(p3 / 10) * 10;
    it.priceYoY = p3 === null || p3y === null ? null : Math.round((p3 / p3y - 1) * 1000) / 10;
    var filled = it.price.concat(it.market, it.interest).filter(function (v) { return v !== null; }).length;
    it.coverage = Math.round(filled / 72 * 100);
    it.keywords = keywords[it.id];
    var shipSeason = it.ship.type === 'season';
    it.environment = shipSeason
      ? it.name + '은(는) ' + it.ship.start + '~' + it.ship.end + '월에 출하가 몰리고, 비수기에는 저장·수입 물량이 가격을 좌우한다는 가정(예시).'
      : it.name + '은(는) 연중 출하되지만 기상에 따라 산지 물량이 크게 흔들린다는 가정(예시).';
    it.docs = [];
    if (['greenonion', 'pepper', 'minari'].indexOf(it.id) < 0) it.docs.push({ type: '시장 리포트', title: it.name + ' 산지·출하 동향 2026 (가상)', publisher: '가상 농업관측 리포트', date: '2026-09',
      snippet: shipSeason ? '올해 ' + it.name + ' 출하는 ' + it.ship.start + '월부터 늘어날 것으로 가정한 가상 요약이다.' : '산지 작황에 따라 출하량이 달라진다고 가정한 가상 요약이다.' });
    it.docs.push({ type: '규격·표시', title: it.name + ' 표준규격·원산지 표시 요약 (가상 요약본)', publisher: '가상 규격 문서', date: '2026-05',
      snippet: '등급·포장 단위와 원산지 표시 방법을 가정해 정리한 가상 문서다. 실제 기준은 원문으로 확인해야 한다.' });
  });

  return { meta: meta, months: months, items: items, sources: sources };
})();
