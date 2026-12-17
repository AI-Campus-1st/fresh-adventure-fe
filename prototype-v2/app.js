/**
 * fresh-adventure — Concept Prototype v2 (12/7 decisions): application logic.
 *
 * Screens (hash routes, letters/digits/hyphens only):
 *   #ai                  AI 소싱 — 이번 주 AI 요약 + 신호 카드, 질문창, 예상 질문 (키워드 버튼 없음, main #65)
 *   #evidence-<signal>   근거 보기 — 신호 하나를 크게, 위쪽 가로 탭, 탭에 맞춘 예상 질문
 *   #item-<id>           품목 상세 (상품 인텔리전스 화면, 메뉴 없이 품목 링크로만 들어옴)
 *   #chat-<cid>          대화 — 그 대화의 리포트 목록
 *   #report-<cid>-<rid>  리포트 — 질문 → 탐험 중 → 고정 10개 섹션 초안
 *   #history             기록 (대화 전체 보기)
 *   #help                안내
 *
 * Simulated AI only: deterministic rules over window.FA_DATA (synthetic). It never creates or
 * changes indicator values or grades. Conversations are kept in memory and, when the browser
 * allows it, in localStorage (convenience only).
 */
(function () {
  'use strict';

  /* ================================================================
   * 1. Data
   * ================================================================ */
  const D = window.FA_DATA;
  const ITEMS = D.items;
  const byId = Object.fromEntries(ITEMS.map(i => [i.id, i]));
  const GRADE_RANK = { S: 0, A: 1, B: 2, C: 3, D: 4, 'N/A': 5 };
  const GRADE_MEANING = { S: '최우선 검토', A: '높은 검토 우선순위', B: '일반 검토 우선순위', C: '신중한 검토 필요', D: '낮은 검토 우선순위', 'N/A': '근거 부족 — 등급 미발급' };
  const PAL = window.FACharts.PALETTE;

  /* ================================================================
   * 2. Formatting
   * ================================================================ */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const NA = '<span class="na-text">값 없음</span>';
  const pctText = v => (v === null || v === undefined ? '값 없음' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%');
  const pct = v => (v === null || v === undefined ? NA : `<span class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${pctText(v)}</span>`);
  const won = v => (v === null || v === undefined ? NA : v.toLocaleString('ko-KR') + '원/kg');
  /* ⓘ 설명 (v0.7): 화면에 늘 보일 필요가 없는 설명 문장은 제목 옆 ⓘ를 눌러야 펼쳐져요. 출처·기간·한계·고정 고지 문구는 숨기지 않아요(DESIGN §6). */
  const infoBtn = (id, label = '설명 보기') => `<button type="button" class="info-btn" data-info="${id}" aria-expanded="false" aria-controls="info-${id}" aria-label="${label}">ⓘ</button>`;
  const infoPop = (id, html) => `<div class="info-pop small" id="info-${id}" hidden>${html}</div>`;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-info]'); if (!b) return;
    const p = document.getElementById('info-' + b.dataset.info); if (!p) return;
    e.preventDefault(); e.stopPropagation();
    p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden));
  }, true);
  const gradeBadge = (g, lg) => `<span class="grade grade-${g === 'N/A' ? 'NA' : g}${lg ? ' lg' : ''}" title="소싱 등급 ${g}: ${GRADE_MEANING[g]}">${g}</span>`;
  const range = arr => (!arr || !arr.length ? '연중' : arr.length === 1 ? arr[0] + '월' : arr[0] + '~' + arr[arr.length - 1] + '월');
  const itemLink = it => `<a class="item-link" href="#item-${it.id}">${esc(it.name)} ›</a>`;
  const itemBadge = it => `<span class="nm-wrap"><button type="button" class="item-txt" data-item="${it.id}" aria-haspopup="dialog">${esc(it.name)}</button>${gradeBadge(it.grade)}</span>`;
  const names = list => list.map(i => i.name).join(', ');
  const syn = '';
  const isBoundary = it => it.marketGrowth !== null && (it.marketGrowth < 3 || it.relInterest < 3);

  function stamp(d) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  const dayOf = s => String(s).split(' ')[0];

  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2400);
  }

  /** Months from "now" (2026-12) until month m starts (0 = this month). */
  const monthsUntil = m => (m - 12 + 12) % 12;
  /** Months until the item's next start: its typical interest rising start month (MK02) or shipping start month (BS02). */
  const soonest = it => {
    const starts = [];
    if (it.onset) starts.push(onsetMonthWeek(it.onset.week).month);
    if (it.ship.type === 'season') starts.push(it.ship.start);
    return starts.length ? Math.min.apply(null, starts.map(monthsUntil)) : 12;
  };
  /** Shipping months (BS02): year-round = every month, na = none. */
  const shipsIn = (it, m) => it.ship.type === 'year' || (it.ship.type === 'season' && inShip(it.ship, m));
  /* Signal display rules (MARKETING_ANALYTICS v0.8 §3, §5.2.1–5.2.2; BUSINESS_ANALYTICS §4.10) */
  const NOW_MONTH = D.meta.briefingMonth, NOW_WEEK = D.meta.briefingIsoWeek;
  const SURGE_MIN = 1.6, SURGE_BOUNDARY = 1.7;
  const inShip = (s, m) => (s.start <= s.end ? m >= s.start && m <= s.end : m >= s.start || m <= s.end);
  /** '제철' within the shipping season, '제철 끝물' in its last month; year-round, na, and off-season items get none. */
  const shipBadgeOf = it => (it.ship.type !== 'season' || !inShip(it.ship, NOW_MONTH) ? null : NOW_MONTH === it.ship.end ? '제철 끝물' : '제철');
  const BADGE_HELP = {
    '제철': '지금이 이 품목이 많이 출하되는 시기예요. 출하 기록으로 정했고, 관심도와는 따로 봐요.',
    '제철 끝물': '이번 달이 출하 시기의 마지막 달이에요. 다음 달부터 출하가 크게 줄어요.'
  };
  const shipBadge = it => { const b = shipBadgeOf(it); return b ? `<span class="ship-badge${b === '제철 끝물' ? ' end' : ''}" title="${esc(BADGE_HELP[b])}">${b} ⓘ</span>` : ''; };
  const shipText = it => (it.ship.type === 'year' ? '연중 출하' : it.ship.type === 'na' ? '— ' + it.ship.reason : `${it.ship.start}~${it.ship.end}월`);
  /** 상품 인텔리전스 출하 시기: "7~9월 · 지금 제철", "연중 출하", 고추 "-" (배지와 같은 값·기준). */
  const shipLine = it => (it.ship.type === 'na' ? '-' : it.ship.type === 'year' ? '연중 출하' : `${it.ship.start}~${it.ship.end}월${shipBadgeOf(it) ? ' · 지금 ' + shipBadgeOf(it) : ''}`);
  const shipSrc = it => (it.ship.type !== 'season' ? '' : it.ship.basis === 'kamis' ? 'KAMIS 가격 조사 월 기준' : '도매시장 출하 물량 기준');
  /** Weeks from the briefing week to the item's typical rising start week (0–51). */
  const weeksAhead = it => (it.onset ? (it.onset.week - NOW_WEEK + 52) % 52 : null);
  const onsetText = it => { const n = weeksAhead(it); return n <= 4 ? '지금 준비' : n + '주 뒤 시작'; };
  const surgeText = it => `직전 12주의 ${it.surge.toFixed(1)}배`;

  /** Korean particle by final consonant: josa('감자','이','가') → '가'. */
  const josa = (word, withF, withoutF) => {
    const c = String(word).charCodeAt(String(word).length - 1);
    return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0 ? withF : withoutF;
  };

  /* 리포트 시즌 띠 (한 줄 계절성 달력, DESIGN §8.5): 초록 = 출하 월(BS02), 하늘색 = 예년 관심이 오르기 시작하는 달(MK02). 둘은 따로 정한 값. */
  function seasonBand(it) {
    const om = it.onset ? onsetMonthWeek(it.onset.week).month : null;
    const cells = [];
    for (let m = 1; m <= 12; m++) {
      const ship = shipsIn(it, m), start = om === m;
      cells.push(`<i class="sb${ship ? ' peak' : ''}${start ? ' onset' : ''}" title="${m}월${ship ? ' 출하' : ''}${start ? ' · 관심이 오르기 시작' : ''}"></i>`);
    }
    return `<span class="season-band" role="img" aria-label="${esc(it.name)} 출하 ${esc(shipText(it))} · 관심 상승 시작 ${esc(onsetTile(it))}">${cells.join('')}</span>`;
  }
  const seasonHead = () => `<span class="season-band head" aria-hidden="true">${[1,2,3,4,5,6,7,8,9,10,11,12].map(m => `<i>${m}</i>`).join('')}</span>`;
  const seasonLegend = '<span class="small legend-row"><i class="sb peak"></i>출하되는 달 <i class="sb onset"></i>예년에 관심이 오르기 시작하는 달 <i class="sb peak onset"></i>둘 다</span>';

  /* ================================================================
   * 3. Briefing signals (display rules over the synthetic data)
   *    거래 성장·관심 우위 (§5.1, main #152), 관심 급상승 (§5.2.1), 다가오는 시즌 (§5.2.2) follow MARKETING_ANALYTICS v0.8.
   *    근거 보강 필요 still uses a demo definition (DQ01 pending).
   * ================================================================ */
  function buildSignals() {
    const growthJudge = ITEMS.filter(i => i.marketGrowth === null);
    const growth = ITEMS.filter(i => i.marketGrowth !== null && i.marketGrowth > 0 && i.relInterest > 0)
      .sort((a, b) => b.relInterest - a.relInterest).slice(0, 3);
    // 다가오는 시즌: 예년 상승 시작 주가 앞으로 1–12주 안, 가까운 순 최대 3개 (배지 없음)
    const season = ITEMS.filter(i => i.onset && weeksAhead(i) >= 1 && weeksAhead(i) <= 12)
      .sort((a, b) => weeksAhead(a) - weeksAhead(b)).slice(0, 3);
    const gaps = ITEMS.filter(i => i.grade === 'N/A' || i.priceGap);
    const boundary = growth.find(isBoundary);
    // 관심 급상승: 1.6배 이상(저검색량 제외), 3개를 넘으면 '제철 끝물'이 아닌 품목부터, 높은 순 표시
    const surge = ITEMS.filter(i => i.surge && i.surge >= SURGE_MIN)
      .sort((a, b) => (shipBadgeOf(a) === '제철 끝물') - (shipBadgeOf(b) === '제철 끝물') || b.surge - a.surge).slice(0, 3)
      .sort((a, b) => b.surge - a.surge);
    return [
      { id: 'surge', title: '관심 급상승', metric: '다른 품목 대비 관심 · 최근 2주 ÷ 직전 12주',
        desc: '다른 품목보다 관심이 갑자기 늘어난 품목',
        basis: `다른 품목 대비 관심(예년 같은 주 대비, 16개 품목 중앙값으로 나눈 값)의 최근 2주 평균 ÷ 직전 12주 평균 ${SURGE_MIN}배 이상 · 기준 주 ${D.meta.surgeRefWeeks}`,
        items: surge, judge: [],
        row: i => `다른 품목보다 갑자기 늘었어요 · ${surgeText(i)}`, val: i => `×${i.surge.toFixed(1)}`,
        questions: [`관심 급상승 품목(${names(surge)})의 근거를 보여 줘`, `${surge[0] ? surge[0].name : ''} 관심이 갑자기 오른 이유를 정리해 줘`] },
      { id: 'season', title: '곧 찾는 시기', metric: '예년 관심 상승 시작까지',
        desc: '예년에 관심이 오르기 시작한 주가 앞으로 1~12주 안인 품목',
        basis: `예년 상승 시작 주 (과거 연도 중앙값, 쇼핑 클릭 · 단감·마늘은 검색) · 이번 주 ISO ${NOW_WEEK}주 기준 1~12주 뒤`,
        items: season, judge: [],
        row: i => `예년 ${i.onset.week}주부터 관심 상승 · ${onsetText(i)}`, val: i => onsetText(i),
        questions: [`다가오는 시즌 품목(${names(season)})의 준비 시기를 비교해 줘`, `${season[0] ? season[0].name : ''} 성수기 전에 확인할 점을 정리해 줘`] },
      { id: 'growth', title: '거래 성장·관심 우위', metric: '시장 성장률 / 관심(다른 품목 대비)',
        desc: '시장도 커지고, 관심도 다른 품목보다 높은 품목',
        basis: '시장 최근 12개월 · 관심 최근 3개월(8~10월)',
        items: growth, judge: growthJudge,
        row: i => `시장 ${pctText(i.marketGrowth)} · 관심 다른 품목 대비 ${pctText(i.relInterest)}`, val: i => `거래 ${pctText(i.marketGrowth)} · 관심 ${pctText(i.relInterest)}`,
        questions: [`이번 주 '거래 성장·관심 우위' 품목(${names(growth)})의 근거를 비교해 줘`]
          .concat(boundary ? [`${boundary.name}${josa(boundary.name, '이', '가')} 경계 품목인 이유를 알려 줘`] : [])
          .concat([`${names(growth)}의 성수기는 언제야?`]) },
      { id: 'gaps', title: '확인 사항', demo: true,
        desc: '값이 비어 있거나 결측이 있어 판단 전에 확인이 필요한 품목',
        basis: '필수 값 없음 또는 가격 결측',
        items: gaps, judge: [],
        row: i => i.naReason ? '시장 성장률 값 없음' : '가격 결측 3개월',
        questions: [`${names(gaps)}의 근거가 부족한 이유를 보여 줘`] }
    ];
  }
  const SIGNALS = buildSignals();
  const sigById = Object.fromEntries(SIGNALS.map(s => [s.id, s]));
  const KEYWORDS = [sigById.growth.items[0], sigById.growth.items[1], sigById.season.items[0]].filter(Boolean);
  const dotNames = list => list.map(i => i.name).join('·');
  const gNames = sigById.growth.items, sNames = sigById.season.items;
  const uNames = sigById.surge.items;
  const last = l => l[l.length - 1].name;
  const HEADLINE_HTML = uNames.length
    ? `이번 주 <b>${esc(dotNames(uNames))}</b>의 관심이 다른 품목보다 갑자기 늘었어요.`
    : `이번 주 <b>${esc(dotNames(gNames))}</b>${josa(last(gNames), '은', '는')} 시장과 관심이 함께 오르고 있어요.`;
  const SUMMARY_HTML = `<b>${esc(dotNames(uNames))}</b>${josa(last(uNames), '은', '는')} 다른 품목보다 관심이 갑자기 늘었어요. ` +
    `<b>${esc(dotNames(gNames))}</b>${josa(last(gNames), '은', '는')} 시장과 관심이 함께 오르는 흐름이고, ` +
    `<b>${esc(dotNames(sNames))}</b>${josa(last(sNames), '은', '는')} 곧 찾는 사람이 늘어나는 시기예요.`;

  /* ================================================================
   * 4. Simulated research engine
   * ================================================================ */
  const OUT_OF_SCOPE = [
    [/발주|주문해/, '발주·주문 실행'], [/판매량|매출 ?예측|수요 ?예측/, '판매량·매출 예측'],
    [/살까|사도 ?될까|들여야 ?할까|매입해야/, '최종 도입 결정']
  ];
  const SEASON_WORDS = { '봄': [3, 4, 5], '여름': [6, 7, 8], '가을': [9, 10, 11], '겨울': [12, 1, 2] };
  const TYPE_LABEL = { compare: '비교하기', season: '시기 보기', price: '가격 보기', interest: '관심 보기', growth: '성장 보기', item: '품목 알아보기', find: '후보 찾기', gaps: '근거 확인' };
  const TYPE_SHORT = { compare: '비교', season: '시기 보기', price: '가격 보기', interest: '관심 보기', growth: '성장 보기', item: '알아보기', find: '찾기', gaps: '근거 확인' };

  function namesIn(t) { return ITEMS.filter(i => t.includes(i.name) || (i.id === 'grape' && t.includes('샤인머스캣'))); }

  /** Pull only the assumption numbers the user typed (판매가·매입가·판매량·고정비). Never estimates. */
  function extractSim(t) {
    // "5,000" · "5천" · "1만2천" · "1.5만" → number
    const num = x => {
      if (!x) return null;
      const t2 = String(x).replace(/[,\s]/g, '');
      const part = u => { if (!u) return 0; const m = u.match(/^([\d.]*)천([\d.]*)$/); if (m) return (m[1] === '' ? 1 : +m[1]) * 1000 + (+m[2] || 0); return +u || 0; };
      const mm = t2.match(/^([\d.]*)만(.*)$/);
      const v = mm ? (mm[1] === '' ? 1 : +mm[1]) * 10000 + part(mm[2]) : part(t2);
      return isFinite(v) && v > 0 ? Math.round(v) : null;
    };
    const N = '([\\d.,]+\\s*(?:만\\s*(?:[\\d.,]+\\s*천?)?|천\\s*[\\d.,]*)?)';
    const pick = res => { for (const re of res) { const m = t.match(new RegExp(re)); if (m) return num(m[1]); } return null; };
    const out = {
      P: pick([`판매가\\s*(?:는|를|가|은)?\\s*${N}`, `${N}\\s*원에\\s*(?:팔|판매)`]),
      C: pick([`매입가\\s*(?:는|를|가|은)?\\s*${N}`, `${N}\\s*원에\\s*(?:사|매입|들여|받)`]),
      Q: pick([`판매량\\s*(?:는|를|가|은)?\\s*${N}`, `${N}\\s*(?:kg|킬로)\\s*(?:를|을)?\\s*(?:팔|판매)`]),
      F: pick([`고정비\\s*(?:는|를|가|은)?\\s*${N}`])
    };
    if (out.P === null && out.C === null && out.Q === null) return null;
    return { P: out.P === null ? '' : String(out.P), C: out.C === null ? '' : String(out.C), Q: out.Q === null ? '' : String(out.Q), F: out.F === null ? '' : String(out.F),
      unitIssue: /박스|상자|개당|봉지|팩/.test(t) };
  }

  /** Interpret a question (optionally continuing a mentioned report). Returns a plain JSON run. */
  function interpret(text, base) {
    const t = text.trim();
    const oos = OUT_OF_SCOPE.filter(([re]) => re.test(t)).map(([, l]) => l);
    if (oos.length && !base) return { oos, type: 'find', ids: [], na: [], label: '범위 밖 요청' };
    const simulation = /마진|손익|원가|수익/.test(t);
    let named = namesIn(t);
    let type = null;
    if (/동반 ?상승/.test(t)) named = sigById.growth.items.slice();
    if (/다가오는 ?시즌/.test(t)) { named = sigById.season.items.slice(); type = 'season'; }
    if (/근거가 ?부족/.test(t)) { named = sigById.gaps.items.slice(); type = 'gaps'; }
    // '출하 기간' 필터 대신 (main #82): 이번 달 출하 시즌 안의 품목 (BUSINESS_ANALYTICS §4.10, 배지와 같은 기준)
    if (/출하 ?중|지금 ?제철/.test(t)) { named = ITEMS.filter(i => shipBadgeOf(i) && (!/과일/.test(t) || i.group === '과일') && (!/채소/.test(t) || i.group === '채소')); type = 'season'; }
    if (!type && base && /빼|제외|추가|넣어|도 ?같이/.test(t)) type = base.type;
    if (!type) {
      if (/비교/.test(t) && (named.length >= 2 || (base && base.ids.length >= 2))) type = 'compare';
      else if (/시즌|시기|언제|준비|성수기/.test(t)) type = 'season';
      else if (/가격|변동|안정/.test(t)) type = 'price';
      else if (/관심|인기|뜨는/.test(t)) type = 'interest';
      else if (/성장|커지/.test(t)) type = 'growth';
      else if (named.length === 1) type = 'item';
      else type = base ? base.type : 'find';
    }
    const group = /과일/.test(t) ? '과일' : /채소/.test(t) ? '채소' : (base && base.group) || '';
    let months = base ? base.months : null, monthLabel = base ? base.monthLabel : '';
    Object.keys(SEASON_WORDS).forEach(w => { if (t.includes(w)) { months = SEASON_WORDS[w]; monthLabel = w + '(' + range(months) + ')'; } });

    let ids, note = '';
    if (base && /빼|제외/.test(t) && named.length) {
      ids = base.ids.filter(id => !named.some(n => n.id === id));
      note = names(named) + ' 빼고';
    } else if (base && /추가|넣어|도 ?같이|도 ?넣/.test(t) && named.length) {
      ids = base.ids.concat(named.map(n => n.id).filter(id => !base.ids.includes(id)));
      note = names(named) + ' 추가';
    } else if (named.length) {
      ids = named.map(n => n.id);
    } else if (base && !group && !months) {
      ids = base.ids.slice();
    } else {
      let pool = ITEMS.filter(i => (!group || i.group === group) && (!months || months.some(m => shipsIn(i, m))));
      const key = {
        growth: i => i.marketGrowth, interest: i => i.relInterest, price: i => -i.volatility,
        season: i => -soonest(i),
        find: i => (i.grade === 'N/A' ? -99 : 10 - GRADE_RANK[i.grade] + i.relInterest / 100)
      }[type] || (i => 10 - GRADE_RANK[i.grade]);
      pool = pool.filter(i => key(i) !== null).sort((a, b) => key(b) - key(a));
      ids = pool.slice(0, 4).map(i => i.id);
    }
    const na = ids.filter(id => byId[id].grade === 'N/A');
    const label = [TYPE_LABEL[type], ids.length ? names(ids.map(id => byId[id])) : (group || '16개 품목'), monthLabel].filter(Boolean).join(' · ');
    const sim = extractSim(t) || (base && base.sim) || null;
    return { type, ids: ids.filter(id => !na.includes(id)), na, group, months, monthLabel, simulation: simulation || !!sim, sim, attachReview: /검토 ?기록/.test(t), note, label, oos: oos.length ? oos : null, boundaryAsk: /경계/.test(t) };
  }

  function subtitleFor(run) {
    if (run.oos) return '범위 밖 요청';
    const list = run.ids.concat(run.na).map(id => byId[id].name);
    if (run.note) return `${run.note} 다시 ${TYPE_SHORT[run.type]}`.slice(0, 20);
    if (run.monthLabel) return `${run.monthLabel.split('(')[0]} ${run.group || '품목'} ${TYPE_SHORT[run.type]}`;
    if (list.length && list.length <= 2) return `${list.join('·')} ${TYPE_SHORT[run.type]}`;
    if (list.length) return `${list.slice(0, 2).join('·')} 외 ${TYPE_SHORT[run.type]}`;
    return `${run.group || '품목'} ${TYPE_SHORT[run.type]}`;
  }

  /** "도입 시뮬레이션 (MD 입력 가정)" block. mode = 'draft' | 'report'. */
  function simBlock(r, mode) {
    const sm = r.sim;
    if (!sm) return '';
    if (sm.source === 'noitem') return '<p class="sim-na">어느 품목으로 계산할지 정해지지 않았어요. 품목 하나를 정해 다시 물어봐 주세요.</p>';
    const it = byId[sm.itemId];
    if (sm.source === 'missing' || sm.unitIssue) {
      return `<p class="sim-na warn">${sm.unitIssue ? '단위가 kg이 아니라 계산하지 않았어요(박스·개 등). kg 기준 값으로 알려 주세요.' : `${esc(it.name)}의 판매가·매입가·판매량 가정이 없어 계산하지 않았어요. AI는 가정값을 대신 만들지 않아요.`}</p>
        ${mode === 'draft' ? `<div class="sim-inline" data-sim-form="${r.id}">
          ${['P', 'C', 'Q', 'F'].map(x => `<label><span>${{ P: '판매가 (원/kg)', C: '매입가 (원/kg)', Q: '예상 판매량 (kg)', F: '고정비 (원, 선택)' }[x]}</span><input class="input" data-k="${x}" inputmode="numeric" value="${esc((sm.partial && sm.partial[x]) || '')}"></label>`).join('')}
          <button type="button" class="btn sm primary" data-sim-save="${r.id}">이 값으로 계산</button>
          <a class="btn sm" href="#review-${it.id}">도입 검토에서 입력 ›</a></div>` : ''}`;
    }
    const a = sm.inputs, res = simRun(it, a), u = unitOf(it);
    const rec = S.reviews[it.id];
    const newer = sm.source === 'review' && rec && rec.versions.length > sm.version;
    const srcLine = sm.source === 'question' ? '가정 출처: 질문에 입력한 값' : sm.source === 'draft' ? '가정 출처: 초안에서 입력한 값' : `가정 출처: 도입 검토 기록 v${sm.version} (${esc(sm.at)} 저장)${newer ? ' · <b class="neg">더 최신 기록 있음</b>' : ''}`;
    const km = res.state === 'ok' ? res.kamis : null;
    return `<p class="small">${esc(it.name)} · ${srcLine}</p>
      <div class="table-wrap"><table><tbody>
        <tr><td class="rk-c">가정</td><td>판매가 ${a.P ? won0(+a.P) + '/' + u : '—'} (${esc(a.srcP)}) · 매입가 ${a.C ? won0(+a.C) + '/' + u : '—'} (${esc(a.srcC)}) · 예상 판매량 ${a.Q ? (+a.Q).toLocaleString('ko-KR') + u : '—'} (${esc(a.srcQ)}) · ${a.F ? '고정비 ' + won0(+a.F) : '고정비 미반영'}</td></tr>
        <tr><td class="rk-c">계산</td><td>${res.state === 'ok' ? `예상 매출 ${wonS(res.revenue)} · 마진율 ${pctS(res.margin)}(고정비 반영 전) · 참고 초도 발주 ${wonS(res.order_amount)} (확정 아님) · 손익분기 ${numS(res.be_qty)}${u} (${pctS(res.be_rate)})` : '계산할 수 없어요 (값 확인 필요)'}</td></tr>
        <tr><td class="rk-c">시장 참고값</td><td>${km && km.price !== null ? `KAMIS 도매가 ${won0(km.price)}/${u} (${km.month})${km.sample ? ' · 예시 값' : ''}${km.diff_pct !== null ? ` · 입력 매입가가 ${Math.abs(km.diff_pct * 100).toFixed(1)}% ${km.diff_pct >= 0 ? '높아요' : '낮아요'} (참고)` : ''} · 시장 도매가 ≠ 매입 원가` : 'KAMIS 도매가 -'}</td></tr>
        <tr><td class="rk-c">확인할 점</td><td>${res.state === 'ok' && res.points.length ? res.points.map(p => esc(pointText(p))).join('<br>') : '해당 없음 (도입해도 된다는 뜻은 아니에요)'}</td></tr>
      </tbody></table></div>
      <p class="small">MD가 입력한 가정에 따른 계산이며, 예측이나 추천이 아니에요. 등급과 검토 구분에는 쓰지 않아요.${mode === 'report' ? '' : ` <a href="#review-${it.id}">도입 검토 기록에서 자세히 ›</a>`}</p>`;
  }

  /* ---- Review conclusion (rule-based wording over stored values; review priority, not a purchase decision) ---- */
  function reviewOf(it) {
    if (it.grade === 'N/A') return { key: 'hold', label: '판단 보류', reason: it.naReason };
    const up = it.marketGrowth > 0, hot = it.relInterest > 0;
    const parts = [];
    parts.push(it.marketGrowth >= 0 ? `거래 ${pctText(it.marketGrowth)} 증가` : `거래 ${pctText(it.marketGrowth)} 감소`);
    parts.push(`관심 다른 품목 대비 ${pctText(it.relInterest)}`);
    const st = levelOf(RANKS.stable(it));
    parts.push(st === '상위' ? '가격 안정' : st === '하위' ? '가격 변동 큼' : '가격 변동 보통');
    const reason = parts.join(' · ');
    if ((it.grade === 'A' || it.grade === 'B' || it.grade === 'S') && up && hot) return { key: 'first', label: '우선 검토', reason };
    if (up || hot) return { key: 'cond', label: '조건부 검토', reason };
    return { key: 'care', label: '신중 검토', reason };
  }
  function headlineFor(list, naList) {
    const firsts = list.filter(it => reviewOf(it).key === 'first');
    const weak = list.filter(it => reviewOf(it).key === 'care');
    let h = firsts.length
      ? `${names(firsts)}${josa(firsts[firsts.length - 1].name, '을', '를')} 우선 검토할 만해요. 거래가 늘고, 관심도 다른 품목보다 높아요.`
      : list.length ? `이번 조건에서는 바로 우선 검토할 품목이 없어요. ${names(list.slice(0, 2))}부터 추가 확인이 필요해요.` : '조건에 맞는 품목이 없어요.';
    if (weak.length) h += ` ${names(weak)}${josa(weak[weak.length - 1].name, '은', '는')} 거래와 관심이 모두 약해 신중하게 봐야 해요.`;
    if (naList.length) h += ` ${names(naList)}${josa(naList[naList.length - 1].name, '은', '는')} 값이 비어 판단을 보류해요.`;
    return h;
  }

  /** Build the fixed 9-section report (HTML) from a run. charts[] collects charts to draw after insert. */
  function reportSections(r, charts) {
    const run = r.run;
    if (run.oos) {
      return `<div class="notice warn"><b>이 요청은 서비스 범위 밖이에요: ${esc(run.oos.join(', '))}</b><br>
        프레시 어드벤처는 시장조사와 검토 근거를 정리해요. 발주·판매량 예측·최종 도입 결정은 MD와 조직이 해요.
        대신 "○○ 근거를 비교해 줘", "○○ 성수기는 언제야?"처럼 물어보면 근거를 정리해 드려요.</div>`;
    }
    const list = run.ids.map(id => byId[id]);
    const naList = run.na.map(id => byId[id]);
    const all = list.concat(naList);
    // Sources written out as text so the report reads the same on screen, in print/PDF and in the downloaded file.
    const SRC = {
      all: `(출처: 거래 BS01 · 관심 MK01 · 가격 KAMIS, ${D.meta.dataAsOf} 기준)`,
      biz: `(출처: 거래 BS01 ${D.meta.marketPeriod} · 가격 KAMIS 24개월)`,
      mkt: `(출처: MK01 데이터랩 쇼핑인사이트 파생, ${D.meta.interestPeriod})`
    };
    // v0.7: 출처는 문장마다 붙이지 않고 '근거 자료·출처' 구역에만 모아요(상품 인텔리전스와 같은 규칙).
    const ev = () => '';
    const top = list[0];
    const boundary = list.filter(isBoundary);
    const SECS = [];

    SECS.push(['요약', `
      <div class="exec"><p class="exec-head"><span class="exec-tag">검토 결론</span>${esc(headlineFor(list, naList))}</p>
      <ul class="exec-list">${all.map(it => { const rv = reviewOf(it); return `<li><b>${esc(it.name)}</b> <span class="rv rv-${rv.key}">${rv.label}</span> <span>${esc(rv.reason)}</span> ${ev(it)}</li>`; }).join('')}</ul></div>
      ${run.simulation ? '<p class="notice info">마진·손익은 서비스가 예측하지 않아요. 판매가·매입가·판매량 가정을 넣으면 도입 시뮬레이션에서 계산할 수 있어요.</p>' : ''}
      <p class="small">${esc(TYPE_LABEL[run.type])} 기준 · 관찰 기간 거래 ${esc(D.meta.marketPeriod)}, 관심 ${esc(D.meta.interestPeriod)} · 검토 우선순위이며 구매 추천이 아니에요.</p>`]);

    /* 12/8: 상품 인텔리전스·후보 비교 요약을 기본으로 넣음 — shortlist를 '후보 비교 요약'(대분류별 표)으로 키우고 '품목 요약' 카드 추가. */
    SECS.push(['후보 비교 요약', cmpSummary(all, r), cmpSummaryInfo(all)]);
    SECS.push(['품목 요약', itemSummary(all), '월 거래량은 최근 12개월 평균이에요.']);

    SECS.push(['비즈니스 분석', `<ul>${list.map(it => `<li>${esc(it.name)}: 시장 성장 ${pctText(it.marketGrowth)} (최근 12개월), 최근 월 가격지수 ${latestIndexText(it)}, 가격 변동성 ${volText(it)} ${ev(it, 'biz')}${it.priceGap ? ` · <span class="neg">${esc(it.priceGap)}</span>` : ''}</li>`).join('')}</ul>
      ${list.length ? heatmapHtml(list) : ''}
      <p class="small">시장 가격은 KAMIS 도매가 기준이며 매입 원가나 마진이 아니에요.</p>`]);

    SECS.push(['마케팅 분석', `<ul>${all.map(it => `<li>${esc(it.name)}: 관심 다른 품목 대비 ${pctText(it.relInterest)} (작년 대비 원래 값 ${pctText(it.yoyInterest)}) ${ev(it, 'mkt')}</li>`).join('')}</ul>
      <div class="season-table">${seasonHead()}${all.map(it => `<div class="season-row"><span>${esc(it.name)}</span>${seasonBand(it)}</div>`).join('')}${seasonLegend}</div>
`, `16개 품목 모두 작년보다 클릭이 줄어 원래 값은 모두 마이너스예요(중앙값 ${pctText(D.meta.interestMedianYoY)}). 네이버 쇼핑 이용 방식 변화 영향으로 보여, 다른 품목과 비교한 값으로 판단해요. 관심 지수는 판매량이 아니에요.`]);

    SECS.push(['소싱 등급 설명', `<ul class="grade-list">${list.map(it => `<li>${gradeBadge(it.grade)} <b>${esc(it.name)}</b> · ${GRADE_MEANING[it.grade]}</li>`).join('')}${naList.map(it => `<li>${gradeBadge('N/A')} <b>${esc(it.name)}</b> · ${esc(it.naReason)}</li>`).join('')}</ul>
      <p class="small">프로토타입 예시 등급이에요.</p>`, '등급은 데이터에 저장된 값을 그대로 읽어요. AI는 등급을 만들거나 바꾸지 않아요.']);

    SECS.push(['근거 자료·출처', `<div class="table-wrap"><table><thead><tr><th>근거</th><th>출처</th><th>기간</th><th>쓰인 곳</th></tr></thead><tbody>
      <tr><td>시장 성장률</td><td>BS01 시장 지표 (도매시장 거래량)</td><td>${esc(D.meta.marketPeriod)}</td><td>요약 · 후보 비교 요약 · 비즈니스 분석 · 결론</td></tr>
      <tr><td>관심 증가율 (지속 관심 3개월)</td><td>MK01 · NAVER 데이터랩 쇼핑인사이트 파생 지표</td><td>${esc(D.meta.interestPeriod)}</td><td>요약 · 후보 비교 요약 · 마케팅 분석</td></tr>
      <tr><td>시장 가격 · 월별 가격 지수 · 가격 변동성</td><td>KAMIS 도매가</td><td>${esc(D.months[0])} ~ ${esc(D.months[23])} (24개월)</td><td>요약 · 품목 요약 · 비즈니스 분석</td></tr>
      <tr><td>출하 시기</td><td>출하 시즌 (BS02)</td><td>—</td><td>후보 비교 요약 · 품목 요약 · 마케팅 분석</td></tr>
      </tbody></table></div>
      <p class="small">데이터 기준월 ${esc(D.meta.dataAsOf)} ${syn} · 이 프로토타입의 모든 값은 합성(가상) 값이에요.</p>`]);

    SECS.push(['리스크·한계', `<div class="caution-list">${all.map(it => it.concerns.length ? `<p class="caution-line"><span class="badge-caution">주의</span> <b>${esc(it.name)}</b> · ${esc(it.concerns.join(' · '))}</p>` : '').join('')}
      ${boundary.map(it => `<p class="caution-line"><span class="badge-caution">주의</span> <b>${esc(it.name)}</b> · 경계 품목 — 값이 0에 가까워 다음 계산에서 바뀔 수 있어요</p>`).join('')}
      <p class="caution-line"><span class="badge-caution">주의</span> 관심 지수는 판매량·구매 확률·점유율이 아니에요.</p>
      <p class="caution-line"><span class="badge-caution">주의</span> 시장 가격 ≠ 매입 원가예요.</p></div>`]);

    SECS.push(['추가 조사 권장', `<ul>${all.map(it => `<li>${esc(it.name)}: ${esc(it.needs.join(', '))}</li>`).join('')}
      ${run.simulation && (!r.sim || r.sim.source === 'missing' || r.sim.unitIssue) ? '<li>마진·손익분기: 판매가·매입가·판매량 가정이 없어 계산하지 않았어요. 도입 검토 기록에서 가정을 넣어 계산해 보세요.</li>' : ''}
      <li>공급 조건·매입 원가·물류 확인은 서비스 범위 밖이며 MD가 직접 해요.</li></ul>`]);

    if (r.sim && r.sim.source !== 'missing' && r.sim.source !== 'noitem' && !r.sim.unitIssue) SECS.push(['도입 시뮬레이션 (MD 입력 가정)', simBlock(r, 'report')]);

    const firsts = list.filter(it => reviewOf(it).key === 'first');
    const nextItem = firsts[0] || list[0];
    SECS.push(['결론', `<div class="table-wrap"><table>
      <thead><tr><th>품목</th><th>검토 구분</th><th>이유</th><th>다음 할 일</th></tr></thead>
      <tbody>${all.map(it => { const rv = reviewOf(it); return `<tr><td><b>${esc(it.name)}</b></td><td><span class="rv rv-${rv.key}">${rv.label}</span></td><td>${esc(rv.reason)}</td><td>${esc(it.needs[it.needs.length - 1])}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="conclusion">${firsts.length ? `${esc(names(firsts))}${josa(firsts[firsts.length - 1].name, '을', '를')} 우선 검토 대상으로 보고, ` : ''}${nextItem ? `${esc(nextItem.name)}${nextItem.ship.type === 'season' ? ` 출하 시기(${shipText(nextItem)}) 전에` : ''} 공급처 견적과 산지 일정을 확인하는 것이 다음 단계예요.` : ''}</p>
      <p class="small">이 결론은 데이터로 본 검토 우선순위예요. 도입 여부는 공급 조건과 원가를 확인한 뒤 MD가 결정해요.</p>`]);

    return SECS.map(([title, body, info], k) => `<section class="rsec"><h2>${k + 1}. ${title}${info ? ' ' + infoBtn(`rs-${r.id}-${k}`, `${title} 설명`) : ''}</h2>${info ? infoPop(`rs-${r.id}-${k}`, info) : ''}${body}</section>`).join('');
  }

  /** 리포트 '후보 비교 요약' — 대분류(과일·채소)별 표. 후보 비교는 분류 제한 없음(12/8) → 링크 하나로 N/A 뺀 앞 4개를 담음. */
  function cmpSummary(all, r) {
    if (!all.length) return '<p class="empty">조건에 맞는 품목이 없어요</p>';
    const groups = [];
    all.forEach(it => { let g = groups.find(x => x.name === it.group); if (!g) groups.push(g = { name: it.group, items: [] }); g.items.push(it); });
    const ids = all.filter(it => it.grade !== 'N/A').slice(0, 4).map(it => it.id);
    const link = ids.length >= 2 ? `<a class="rcmp-link" href="#compare" data-cmp-set="${ids.join(',')}">후보 비교에서 열기 ›</a>` : '';
    // v0.7: '과일 4개'와 '후보 비교에서 열기 ›'를 한 줄에. 분류 안내·N/A 안내는 구역 제목 옆 ⓘ로.
    return groups.map((g, k) => {
      return `<div class="rcmp-group"><div class="rcmp-head"><span><b>${esc(g.name)}</b> <span class="small">${g.items.length}개</span></span>${k === 0 ? link : ''}</div>
        <div class="table-wrap"><table><thead><tr><th>품목</th><th>소싱 등급</th><th class="num">시장 성장</th><th class="num">지속 관심 (3개월)</th><th>급상승 관심 (2주)</th><th>출하 시기</th><th class="num">데이터 커버리지</th><th>근거 상태</th></tr></thead>
        <tbody>${g.items.map(it => `<tr id="row-${r.id}-${it.id}"><td>${itemLink(it)}</td><td>${gradeBadge(it.grade)}</td><td class="num">${pct(it.marketGrowth)}</td><td class="num">${pct(it.relInterest)}</td><td>${it.surge ? surgeText(it) : '<span class="na-text">급상승 아님</span>'}</td><td>${esc(shipText(it))}</td><td class="num">${it.coverage}%</td><td>${evidenceState(it)}</td></tr>`).join('')}</tbody></table></div></div>`;
    }).join('');
  }
  const cmpSummaryInfo = all => {
    const groups = [...new Set(all.map(it => it.group))];
    return `${groups.length > 1 ? `${groups.join('·')}가 함께 있어 분류별로 나눠 보여 줘요. ` : ''}${all.length > 4 ? '후보 비교에는 N/A를 뺀 앞 4개 품목이 담겨요.' : 'N/A 품목은 후보 비교에 담지 않아요.'}`;
  };

  /** 리포트 '품목 요약' — 상품 인텔리전스 핵심 숫자를 품목별 카드로. */
  function itemSummary(all) {
    if (!all.length) return '<p class="empty">조건에 맞는 품목이 없어요</p>';
    const kv = (k, v) => `<div class="ris-kv"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="ris-grid">${all.map(it => `<div class="ris-card">
        <div class="ris-top"><b>${esc(it.name)}</b> <span class="small">${esc(it.group)}</span> ${gradeBadge(it.grade)}</div>
        <div class="ris-kpis">${kv('월 거래량', it.volumeLast12 === null ? NA : num0(it.volumeLast12 / 12) + '톤')}
        ${kv('거래 성장률', pct(it.marketGrowth))}
        ${kv('가격 변동성', volText(it))}
        ${kv('출하 시기', esc(shipText(it)))}</div>
        <div class="ris-kw">${it.keywords.slice(0, 3).map(k => `<span class="tag">${esc(k)}</span>`).join('')}</div>
        <a class="ris-link" href="#intel-${it.id}">상품 인텔리전스에서 자세히 ›</a></div>`).join('')}</div>
      <p class="small">키워드는 예시예요.</p>`;
  }

  /** Draft = outline with key points: each of the 10 sections shows what it will cover and the main facts it will use.
   *  Full prose, charts, season bands and evidence links are added when the report is generated. */
  function draftOutline(r) {
    const run = r.run;
    const list = run.ids.map(id => byId[id]), naList = run.na.map(id => byId[id]), all = list.concat(naList);
    const n = all.length, nm = names(all) || '해당 품목 없음';
    const top = list[0];
    const lv = (it, key) => levelOf(RANKS[key](it)) || '판단 불가';
    const sec = (title, plan, points, adds) => ({ title, plan, points, adds });
    const S9 = [
      sec('요약', `${TYPE_LABEL[run.type]} 기준 검토 결론`, [
        `예상 결론: ${headlineFor(list, naList)}`,
        `${n}개 품목(${nm})을 다뤄요.`,
        run.simulation ? '마진·손익은 예측하지 않고 도입 시뮬레이션으로 안내해요.' : ''
      ], '보고용 결론 문장, 출처 표기'),
      sec('후보 비교 요약', `${n}개 품목 비교 표`, [], '대분류별 표, 급상승 관심(2주)·출하 시기·커버리지·근거 상태 열, [후보 비교에서 열기]'),
      sec('품목 요약', '상품 인텔리전스 핵심', [], '대표 키워드, [상품 인텔리전스에서 자세히]'),
      sec('비즈니스 분석', '거래(시장) 성장과 가격 흐름', list.map(it => `${it.name}: 거래 ${pctText(it.marketGrowth)} · 가격 변동성 ${it.volatility.toFixed(1)}% (24개월) · 가격 ${lv(it, 'stable') === '상위' ? '안정적' : lv(it, 'stable') === '하위' ? '변동 큼' : '보통'}`), '품목별 24개월 가격 지수(100 = 같은 달 평년), 해석 문장'),
      sec('마케팅 분석', '관심과 시즌', all.map(it => `${it.name}: 지속 관심(3개월) ${pctText(it.relInterest)}${it.surge ? ` · 급상승 관심(2주) ${surgeText(it)}` : ''} · 출하 ${shipText(it)} · 관심 상승 시작 ${onsetTile(it)}`), '12개월 시즌 띠(출하 월·관심 상승 시작), 원래 값(작년 대비) 설명'),
      sec('소싱 등급 설명', '품목별 등급과 이유', list.map(it => `${it.name}: ${it.grade} — 거래 ${lv(it, 'growth')} · 관심 ${lv(it, 'interest')} · 가격 안정 ${lv(it, 'stable')}`).concat(naList.map(it => `${it.name}: N/A — ${it.naReason}`)), '기준별 순위와 설명'),
      sec('근거 자료·출처', '사용할 데이터', [`거래(시장): BS01 · ${D.meta.marketPeriod}`, `관심: MK01 데이터랩 쇼핑인사이트 파생 · ${D.meta.interestPeriod}`, '시장 가격: KAMIS · 24개월'], '문장마다 출처 표기'),
      sec('리스크·한계', '확인할 점', all.filter(it => it.concerns.length).map(it => `${it.name}: ${it.concerns.join(' · ')}`).concat(['공통: 관심 지수는 판매량이 아니고, 시장 가격은 매입 원가가 아니에요']), ''),
      sec('추가 조사 권장', '다음에 확인할 일', all.map(it => `${it.name}: ${it.needs.join(' · ')}`).concat(run.simulation ? ['마진·손익: 도입 시뮬레이션에서 판매가·매입가·판매량 가정으로 계산'] : []), '')
    ];
    const bySec = Object.fromEntries(S9.map(x => [x.title, x]));
    const adds = t => bySec[t] && bySec[t].adds ? `<span class="ol-adds">생성하면 + ${esc(bySec[t].adds)}</span>` : '';
    const fmtPoint = p => {
      const m = p.match(/^(.{1,14}?)(: | — )(.+)$/);
      return m ? `<span class="pt-k">${esc(m[1])}</span><span class="pt-v">${esc(m[3])}</span>` : `<span class="pt-v">${esc(p)}</span>`;
    };
    const bullets = t => `<ul class="pts">${bySec[t].points.filter(Boolean).map(p => `<li>${fmtPoint(p)}</li>`).join('') || '<li class="small">해당 없음</li>'}</ul>`;
    const tbl = (cols, rows, numCols = []) => `<div class="table-wrap"><table class="ol-table"><thead><tr>${cols.map((c, i) => `<th class="${numCols.includes(i) ? 'num' : ''}">${c}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map((c, i) => typeof c === 'object' ? `<td colspan="${c.span}">${c.html}</td>` : `<td class="${numCols.includes(i) ? 'num' : ''}">${c}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}" class="empty">해당 없음</td></tr>`}</tbody></table></div>`;
    const head = (no, t) => `<div class="ol-title"><b>${t}</b>${adds(t)}</div>`;
    return `<article class="outline">
      <div class="outline-head"><b>리포트 초안</b>
        <span class="small">리포트에 들어갈 내용과 핵심 수치예요. 괜찮으면 [리포트 생성하기]로 문장·그래프·출처를 채우고, 바꾸고 싶으면 [리포트 수정하기]로 조건을 고쳐 주세요.</span></div>

      <section class="ol-key">${head(1, '요약')}${bullets('요약')}</section>


      <section class="ol-sec">${head(3, '후보 비교 요약')}
        <div class="table-wrap"><table class="ol-table"><thead><tr><th>품목</th><th>등급</th><th class="num">거래</th><th class="num">지속 관심 (3개월)</th><th>출하 시기</th><th>등급 이유</th></tr></thead><tbody>
        ${all.map(it => `<tr><td><b>${esc(it.name)}</b></td><td>${gradeBadge(it.grade)}</td><td class="num">${pct(it.marketGrowth)}</td><td class="num">${pct(it.relInterest)}</td><td>${esc(shipText(it))}</td>
          <td class="small">${it.grade === 'N/A' ? esc(it.naReason) : `거래 ${lv(it, 'growth')} · 관심 ${lv(it, 'interest')} · 가격 안정 ${lv(it, 'stable')}`}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">조건에 맞는 품목이 없어요</td></tr>'}
        </tbody></table></div></section>

      <section class="ol-sec">${head(3, '품목 요약')}
        ${tbl(['품목', '월 거래량 (12개월 평균)', '거래 성장률', '가격 변동성', '출하 시기'], all.map(it => [`<b>${esc(it.name)}</b>`, it.volumeLast12 === null ? NA : num0(it.volumeLast12 / 12) + '톤', pct(it.marketGrowth), volText(it), esc(shipText(it))]), [1, 2])}</section>

      <section class="ol-sec">${head(4, '비즈니스 분석')}
        ${tbl(['품목', '거래 (시장 성장)', '최근 월 가격지수', '가격 안정'], list.map(it => [`<b>${esc(it.name)}</b>`, pct(it.marketGrowth), latestIndexText(it), `${lv(it, 'stable')} · 변동성 ${volText(it)}`]), [1, 2])}</section>

      <section class="ol-sec">${head(5, '마케팅 분석')}
        ${tbl(['품목', '지속 관심 (3개월)', '급상승 관심 (2주)', '출하 시기'], all.map(it => [`<b>${esc(it.name)}</b>`, pct(it.relInterest), it.surge ? `${it.surge.toFixed(1)}배` : '급상승 아님', esc(shipText(it))]), [1])}</section>

      <section class="ol-sec">${head(6, '소싱 등급 설명')}
        ${tbl(['품목', '등급', '거래', '관심', '가격 안정'], all.map(it => it.grade === 'N/A'
          ? [`<b>${esc(it.name)}</b>`, gradeBadge('N/A'), { html: `<span class="small">${esc(it.naReason)}</span>`, span: 3 }]
          : [`<b>${esc(it.name)}</b>`, gradeBadge(it.grade), lv(it, 'growth'), lv(it, 'interest'), lv(it, 'stable')]))}</section>

      <section class="ol-sec">${head(7, '근거 자료·출처')}
        ${tbl(['지표', '출처', '기간'], [['거래 (시장 성장)', 'BS01 시장 지표', esc(D.meta.marketPeriod)], ['관심', 'MK01 · 데이터랩 쇼핑인사이트 파생', esc(D.meta.interestPeriod)], ['시장 가격', 'KAMIS', '24개월']])}</section>

      <section class="ol-sec">${head(8, '리스크·한계')}
        ${tbl(['품목', '확인할 점'], all.filter(it => it.concerns.length).map(it => [`<b>${esc(it.name)}</b>`, esc(it.concerns.join(' · '))]).concat([['<b>공통</b>', '관심 지수는 판매량이 아니고, 시장 가격은 매입 원가가 아니에요']]))}</section>

      <section class="ol-sec">${head(9, '추가 조사 권장')}
        ${tbl(['품목', '다음에 확인할 일'], all.map(it => [`<b>${esc(it.name)}</b>`, esc(it.needs.join(' · '))]).concat(run.simulation ? [['<b>마진·손익</b>', '도입 시뮬레이션에서 판매가·매입가·판매량 가정으로 계산']] : []))}</section>

      ${r.sim ? `<section class="ol-sec">${head(0, '도입 시뮬레이션 (MD 입력 가정)')}${simBlock(r, 'draft')}</section>` : ''}
      <section class="ol-sec"><div class="ol-title"><b>결론</b><span class="ol-adds">생성하면 + 다음 단계 문장</span></div>
        ${tbl(['품목', '검토 구분', '이유'], all.map(it => { const rv = reviewOf(it); return [`<b>${esc(it.name)}</b>`, `<span class="rv rv-${rv.key}">${rv.label}</span>`, esc(rv.reason)]; }))}</section>
    </article>`;
  }

  /* ================================================================
   * 5. Conversations (대화 기록)
   * ================================================================ */
  const STORE = 'fa-proto-v2-convs';
  const S = { convs: [], seq: 1, ghost: null, mention: null, draft: '', open: {}, showAll: false, memos: {}, basketOpen: false, reviews: {}, compare: [] };
  // Draft = outline of what the report will contain (cheap). Report = filled on request (리포트 생성하기).
  const DRAFT_STEPS = ['질문 해석', '자료 확인', '구성 잡기'];
  const WRITE_STEPS = ['지표 조회', '문서 검색', '문장 작성', '출처 정리'];
  const STEP_MS = 900;
  const busy = r => r.status === 'running' || r.status === 'writing';
  const stepsOf = r => (r.status === 'writing' ? WRITE_STEPS : DRAFT_STEPS);
  const startOf = r => (r.status === 'writing' ? r.writeStartedAt : r.startedAt);

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ convs: S.convs, seq: S.seq, memos: S.memos, seedV: S.seedV, reviews: S.reviews, compare: S.compare })); } catch (e) { /* storage unavailable: keep in memory */ }
  }
  function load() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (v && Array.isArray(v.convs)) { S.convs = v.convs; S.seq = v.seq || 1; S.memos = v.memos || {}; S.seedV = v.seedV || 1; S.reviews = v.reviews || {}; S.compare = (v.compare || []).filter(id => byId[id]); normalizeBasket(); return true; }
    } catch (e) { /* ignore */ }
    return false;
  }
  const newId = p => p + (S.seq++);
  const findConv = cid => S.convs.find(c => c.id === cid);
  const findReport = (cid, rid) => { const c = findConv(cid); return c ? c.reports.find(r => r.id === rid) : null; };
  /** 미리 만든 예시 리포트(12/18 시연 한정, main #82). 직접 만든 리포트는 r.at(실제 시각)이 있다. */
  const isDemo = r => !r.at;
  const demoTag = r => (isDemo(r) ? '<span class="demo-tag">예시 리포트(프로토타입)</span>' : '');
  const reportName = (r, short) => `${r.draft ? '[초안] ' : ''}리포트 ${r.no}${short ? '' : ' · ' + r.subtitle}`;
  /* v0.7 (12/11): 번호는 대화마다 1부터. 대화 화면 밖(메모 바구니·즐겨찾기·다른 화면 표·알림)에서는 '대화 제목 › 리포트 n'. */
  const fullName = (c, r) => `${c.title} › ${reportName(r, true)}`;
  const fullNameHtml = (c, r) => `<span class="fn"><span class="fn-conv">${esc(c.title)}</span><span class="fn-rep"><span class="fn-sep" aria-hidden="true">›</span>${esc(reportName(r, true))}</span></span>`;
  /* 즐겨찾기 (12/8 결정): 생성된 리포트에만. 즐겨찾기 › 리포트 (12/11 이름 변경) = 즐겨찾기한 리포트만. 삭제되면 함께 빠짐(리포트에 저장). */
  const canFav = r => !r.draft && !busy(r);
  const favList = () => { const out = []; S.convs.forEach(c => c.reports.forEach(r => { if (r.fav && canFav(r)) out.push({ c, r }); })); return out.sort((a, b) => (b.r.favAt || 0) - (a.r.favAt || 0)); };
  /* v0.7 (12/11): 즐겨찾기 표시 = 보석. 빈 보석(점선) = 아직, 채워진 분홍 보석 = 즐겨찾기. 로딩에서 캐는 보석과 같은 그림. */
  const GEM_PATH = 'M8 15l6-8h12l6 8-12 18z';
  const favGem = (on, pop) => (on
    ? `<svg class="fav-gem on${pop ? ' pop' : ''}" viewBox="0 0 40 40" aria-hidden="true"><use width="40" height="40" href="#fa-gem" style="--gc:#d0638c"/></svg>`
    : `<svg class="fav-gem" viewBox="0 0 40 40" aria-hidden="true"><path d="${GEM_PATH}" fill="#fff" stroke="#b5aaa4" stroke-width="2" stroke-dasharray="3.2 2.6" stroke-linejoin="round"/></svg>`);
  const starBtn = (c, r, cls = '') => (canFav(r) ? `<button type="button" class="star-btn ${cls} ${r.fav ? 'on' : ''}" data-star="${c.id}:${r.id}" aria-pressed="${!!r.fav}" aria-label="${esc(reportName(r, true))} 즐겨찾기 ${r.fav ? '해제' : ''}" title="${r.fav ? '즐겨찾기에서 빼기' : '즐겨찾기에 넣기'}">${favGem(r.fav, S.favPop === `${c.id}:${r.id}`)}</button>` : '');
  function toggleFav(cid, rid) {
    const r = findReport(cid, rid);
    if (!r || !canFav(r)) return;
    r.fav = !r.fav; r.favAt = r.fav ? Date.now() : null;
    S.favPop = r.fav ? `${cid}:${rid}` : null; setTimeout(() => { S.favPop = null; }, 700);
    save();
    toast(r.fav ? '즐겨찾기에 넣었어요. 왼쪽 메뉴 즐겨찾기 › 리포트에서 볼 수 있어요.' : '즐겨찾기에서 뺐어요.');
  }

  /** Simulation attached to a report: from the question, from a saved 도입 검토 기록 version, or missing. */
  function simForReport(run) {
    if (!run.simulation && !run.attachReview) return null;
    const itemId = run.ids[0] || run.na[0];
    if (!itemId) return { itemId: null, source: 'noitem' };
    const rec = S.reviews && S.reviews[itemId];
    const last = rec && rec.versions.length ? rec.versions[rec.versions.length - 1] : null;
    if (run.sim && run.sim.P !== '' && run.sim.C !== '' && run.sim.Q !== '') {
      return { itemId, source: 'question', inputs: { ...run.sim, srcP: '질문에 입력', srcC: '질문에 입력', srcQ: '질문에 입력', srcF: '질문에 입력' }, unitIssue: run.sim.unitIssue };
    }
    if (last && (run.attachReview || run.simulation)) return { itemId, source: 'review', inputs: JSON.parse(JSON.stringify(last.inputs)), version: last.v, at: last.at };
    return { itemId, source: 'missing', partial: run.sim || null };
  }

  function addReport(conv, question, mentionOf, when, opts = {}) {
    const base = mentionOf ? findReport(conv.id, mentionOf) : null;
    const memos = opts.memos || [];
    const run = interpret([question].concat(memos.map(m => m.note)).join(' '), base ? base.run : null);
    const r = {
      id: newId('r'), cid: conv.id, no: conv.nextNo++, question, mentionOf: mentionOf || null,
      mentionNo: base ? base.no : null, run, subtitle: subtitleFor(run),
      status: opts.done ? 'done' : 'running', draft: opts.generated ? false : true,
      createdAt: when || stamp(new Date()), startedAt: Date.now(), at: when ? null : Date.now(), memos
    };
    r.sim = simForReport(run);
    conv.reports.push(r);
    conv.updatedAt = r.createdAt;
    conv.updatedTs = opts.ts || Date.now();
    return r;
  }
  function newConversation(question, when, opts) {
    const conv = { id: newId('c'), title: '', createdAt: when || stamp(new Date()), updatedAt: '', updatedTs: 0, nextNo: 1, reports: [] };
    S.convs.push(conv);
    const r = addReport(conv, question, null, when, opts);
    conv.title = r.run.oos ? '범위 밖 요청' : (r.subtitle.length > 20 ? r.subtitle.slice(0, 20) : r.subtitle);
    return { conv, r };
  }

  function seed() {
    const a = newConversation('봄에 새로 들여올 만한 과일 뭐 있어?', '12/5 10:12', { done: true, generated: true, ts: 1 });
    a.conv.title = '봄 시즌 과일 후보';
    addReport(a.conv, '@리포트 1 참외는 빼고 다시 정리해 줘', a.r.id, '12/5 10:31', { done: true, ts: 2 });
    const b = newConversation('감귤은 언제 준비해야 해?', '12/6 16:40', { done: true, ts: 3 });
    b.conv.title = '감귤 준비 시기';
    seedExtra();
    seedSim();
  }

  /** More sample conversations so the sidebar shows 전체 보기 and its scroll area. */
  const EXTRA_SEED = [
    ['마늘이랑 양파 비교해 줘', '12/6 09:20', '마늘·양파 비교'],
    ['가격이 안정적인 채소 후보 찾아줘', '12/4 15:05', '가격 안정 채소 후보'],
    ['겨울에 들여올 만한 과일 뭐 있어?', '12/3 11:42', '겨울 과일 후보'],
    ['대파 관심이 갑자기 오른 이유를 정리해 줘', '12/2 17:10', '대파 관심 급상승'],
    ['단감 성수기는 언제야?', '12/1 10:30', '단감 시즌 확인'],
    ['배추랑 무 가격 변동 비교해 줘', '11/28 14:00', '배추·무 가격 비교']
  ];
  function seedSim() {
    const x = newConversation('딸기를 kg당 5,000원에 팔고 3,000원에 사서 1,000kg 팔면 어때?', '12/7 11:05', { done: true, ts: 4 });
    x.conv.title = '딸기 도입 가정 계산';
    S.seedV = 3;
  }
  /** 12/18 시연 첫 장면 (USER_SCENARIO SC2, fe #46): 배추·양파·감자 리포트. 시연 기준일(12/7) 최근 7일 안이라 후보 비교에서 바로 골라요. */
  function seedDemo() {
    const x = newConversation('배추·양파·감자 비교해 줘', '12/7 14:20', { done: true, generated: true, ts: 5 });
    x.conv.title = '배추·양파·감자 비교';
    S.seedV = 5;
  }
  function seedFav() {
    const first = S.convs.flatMap(c => c.reports).find(r => !r.draft && r.status === 'done');
    if (first) { first.fav = true; first.favAt = 1; }
    S.seedV = 4;
  }
  function seedExtra() {
    EXTRA_SEED.forEach(([q, when, title], k) => {
      const x = newConversation(q, when, { done: true, generated: k % 2 === 0, ts: -10 - k });
      x.conv.title = title;
    });
    S.seedV = 2;
  }

  function deleteReport(cid, rid) {
    const conv = findConv(cid);
    if (!conv) return;
    conv.reports = conv.reports.filter(r => r.id !== rid);
    if (!conv.reports.length) S.convs = S.convs.filter(c => c.id !== cid);
    if (S.mention && S.mention.rid === rid) S.mention = null;
    save();
  }
  function deleteConv(cid) {
    S.convs = S.convs.filter(c => c.id !== cid);
    if (S.mention && S.mention.cid === cid) S.mention = null;
    save();
  }

  // Progress ticker for reports being made ("탐험 중")
  setInterval(() => {
    let changed = false;
    S.convs.forEach(c => c.reports.forEach(r => {
      if (!busy(r)) return;
      if (Date.now() - startOf(r) >= stepsOf(r).length * STEP_MS) { if (r.status === 'writing') toast(`${fullName(c, r)}을(를) 생성했어요.`); r.status = 'done'; changed = true; }
    }));
    const cur = parseRoute();
    if (changed) { save(); renderSidebar(); if (cur.name === 'report') render(); return; }
    if (cur.name === 'report') {
      const r = findReport(cur.cid, cur.rid);
      if (r && busy(r)) updateSteps(r);
    }
  }, 250);

  /* ================================================================
   * 6. Modal (alert/confirm are not available in every host)
   * ================================================================ */
  let lastFocus = null;
  function openModal({ title, body, actions }) {
    closeModal();
    lastFocus = document.activeElement;
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `<div class="modal${arguments[0].wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <h2 id="modal-title">${title}</h2><div class="modal-body">${body}</div>
      <div class="modal-actions">${actions.map((a, k) => `<button type="button" class="btn ${a.kind || ''}" data-k="${k}">${esc(a.label)}</button>`).join('')}</div></div>`;
    document.body.appendChild(wrap);
    wrap.addEventListener('click', e => {
      if (e.target === wrap) return closeModal();
      const b = e.target.closest('button[data-k]');
      if (b) { const a = actions[+b.dataset.k]; const keep = a.fn && a.fn(wrap) === false; if (!keep) closeModal(); }
    });
    wrap.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
    const first = wrap.querySelector('input') || wrap.querySelector('button.primary, button.danger') || wrap.querySelector('button');
    first && first.focus();
  }
  function closeModal() {
    const m = document.querySelector('.modal-backdrop');
    if (m) { m.remove(); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  }

  /* ---- Item explanation (rule-based sentences from the stored values; no new numbers) ---- */
  const rankBy = (key, asc) => {
    const list = ITEMS.filter(i => i[key] !== null).sort((x, y) => (asc ? x[key] - y[key] : y[key] - x[key]));
    return it => { const n = list.indexOf(it); return n < 0 ? null : { n: n + 1, of: list.length }; };
  };
  const RANKS = { growth: rankBy('marketGrowth'), interest: rankBy('relInterest'), stable: rankBy('volatility', true) };
  const levelOf = r => (!r ? null : r.n <= Math.round(r.of / 3) ? '상위' : r.n <= Math.round(r.of * 2 / 3) ? '중간' : '하위');

  /** One shared layout for the item popup and the item page:
   *  header (name · grade) → lead (why it is in this week's briefing) → grade reasons (value + meaning + position per criterion)
   *  → price & season → checks. Sentences only restate stored values; no new numbers. */
  function itemDetailHtml(it, chartId) {
    const signals = SIGNALS.filter(sg => sg.items.includes(it) || sg.judge.includes(it));
    const lead = (signals.length
      ? `이번 주 ${signals.map(sg => `<b>'${esc(sg.title)}'</b>`).join(', ')} 브리핑에 올랐어요.`
      : '이번 주 브리핑에는 오르지 않았어요.')
      + (it.surge ? ` <span class="lead-sub">최근 2주 관심이 다른 품목보다 갑자기 늘었어요 (<b>${surgeText(it)}</b>, ${esc(D.meta.surgeRefWeeks)}).</span>` : '');
    const surgeBox = it.surge ? `
      <div class="surge-box">
        <div class="surge-text"><b>최근 2주 사이 다른 품목보다 관심이 갑자기 늘었어요 ${shipBadge(it)}</b>
          <span>${surgeText(it)} (다른 품목과 비교한 값) · 기준 주 ${esc(D.meta.surgeRefWeeks)}${it.surge < SURGE_BOUNDARY ? ' · 경계 품목: 다음 주 계산에서 빠질 수 있어요' : ''}</span>
          <span>아래 '관심'은 최근 3개월 평균이라, 최근 몇 주의 급상승이 아직 덜 반영됐어요.</span></div>
      </div>` : '';
    const st = levelOf(RANKS.stable(it));
    const rows = [
      { label: '거래 성장', value: pct(it.marketGrowth), r: RANKS.growth(it),
        say: it.marketGrowth === null ? '이 기간 시장 데이터가 없어요' : `최근 12개월 동안 ${it.marketGrowth >= 0 ? '늘었어요' : '줄었어요'}` },
      { label: '지속 관심 (3개월)', value: pct(it.relInterest), r: RANKS.interest(it),
        say: `다른 품목보다 ${it.relInterest >= 0 ? '높아요' : '낮아요'}`,
        sub: (it.surge ? '최근 3개월 평균 기준이라 최근 몇 주의 급상승은 덜 반영됐어요 · ' : '') + `작년 대비 원래 값 ${pctText(it.yoyInterest)} · 16개 품목 모두 하락해서 다른 품목과 비교해 봐요` },
      { label: '가격 안정', value: `<span class="unit">변동성</span> ${it.volatility.toFixed(1)}%`, r: RANKS.stable(it),
        say: st === '상위' ? '비교적 안정적이에요' : st === '하위' ? '변동이 큰 편이에요' : '중간 정도예요' }
    ];
    const cnt = lv => rows.filter(x => levelOf(x.r) === lv).length;
    const verdict = it.grade === 'N/A' ? '필요한 값이 비어 있어 등급을 내지 않았어요'
      : cnt('상위') === 3 ? '세 기준 모두 상위예요'
      : `상위 ${cnt('상위')} · 중간 ${cnt('중간')} · 하위 ${cnt('하위')}`;
    return `
      <header class="it-head">
        <div><h2 class="it-name">${esc(it.name)}</h2><span class="it-group">${it.group} · 데이터 기준월 ${D.meta.dataAsOf}</span></div>
        <div class="it-grade">${gradeBadge(it.grade, true)}<span>${esc(GRADE_MEANING[it.grade])}</span></div>
      </header>
      <p class="it-lead">${lead}</p>
      ${surgeBox}

      <section class="it-sec">
        <h3 class="it-h">등급이 ${esc(it.grade)}인 이유 <span class="it-verdict">${verdict}</span></h3>
        ${it.grade === 'N/A' ? `<p class="it-na">${esc(it.naReason)}</p>` : ''}
        <div class="crit">${rows.map(x => `
          <div class="crit-row">
            <span class="crit-label">${x.label}</span>
            <span class="crit-value">${x.value}</span>
            <span class="crit-say">${esc(x.say)}${x.sub ? `<span class="crit-sub">${esc(x.sub)}</span>` : ''}</span>
            <span class="crit-pos">${x.r ? `<span class="gbar" aria-hidden="true"><i style="width:${Math.round((x.r.of - x.r.n + 1) / x.r.of * 100)}%" class="${levelOf(x.r)}"></i></span><span class="gv">${levelOf(x.r)} · ${x.r.of}개 중 ${x.r.n}위</span>` : '<span class="small">판단 불가</span>'}</span>
          </div>`).join('')}</div>
        <p class="it-note">등급은 세 기준을 함께 본 상대적인 검토 우선순위예요. 판매 가능성·수익성을 뜻하지 않고, 산식은 PTS §8(소싱 등급) 정의를 따라요.</p>
      </section>

      <section class="it-sec it-two">
        <div>
          <h3 class="it-h">시장 가격 <span class="it-verdict">최근 ${won(it.priceLatest)}</span></h3>
          <div class="chart" id="${chartId}"></div>
          <p class="it-note">${it.priceGap ? esc(it.priceGap) + ' · ' : ''}KAMIS 도매가 기준이며 매입 원가가 아니에요.</p>
        </div>
        <div>
          <h3 class="it-h">시즌 <span class="it-verdict">출하 ${esc(shipText(it))} · 관심 상승 시작 ${esc(onsetTile(it))}</span></h3>
          <div class="season-table">${seasonHead()}<div class="season-row"><span>${esc(it.name)}</span>${seasonBand(it)}</div>${seasonLegend}</div>
        </div>
      </section>

      <section class="it-sec">
        <h3 class="it-h">확인할 점</h3>
        <ul class="it-checks">${it.concerns.concat(it.needs).map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      </section>`;
  }

  /** Item info as a popup on the same screen (from briefing detail). */
  function itemModal(id) {
    const it = byId[id];
    if (!it) return;
    openModal({
      wide: true,
      title: `<span class="sr-only">${esc(it.name)} 상세</span>`,
      body: itemDetailHtml(it, 'modal-chart'),
      actions: [{ label: '닫기' }, { label: '도입 검토', fn: () => { setTimeout(() => { location.hash = '#review-' + it.id; }, 0); } }]
        .concat(openPool().has(it.id) ? [{ label: '상품 인텔리전스', fn: () => { setTimeout(() => { location.hash = '#intel-' + it.id; }, 0); } }] : [])
        .concat([{ label: '이 품목으로 질문하기', kind: 'primary', fn: () => {
        const q = `${it.name}의 거래와 관심 근거를 보여 줘`;
        if (parseRoute().name === 'ai') { placeQuestion(q); S.flash = true; setTimeout(() => { render(); const t = document.getElementById('q'); t && t.scrollIntoView({ block: 'center' }); }, 0); }
        else suggestQuestion(q);
      } }])
    });
    const el = document.getElementById('modal-chart');
    if (el) window.FACharts.lineChart(el, { labels: D.months, series: [{ name: it.name, values: it.price, color: PAL[0] }], unit: '원/kg', height: 170 });
  }

  function confirmDeleteReport(cid, rid) {
    const conv = findConv(cid), r = findReport(cid, rid);
    if (!r) return;
    const followers = conv.reports.filter(x => x.mentionOf === rid);
    const draftFollowers = followers.filter(x => x.draft);
    const warn = [];
    if (draftFollowers.length) warn.push(`이 리포트를 이어받은 초안이 ${draftFollowers.length}개 있어요. 삭제하면 그 초안이 어떤 리포트에서 시작했는지 볼 수 없어요.`);
    if (r.draft && followers.length) warn.push(`이 초안을 이어받은 리포트가 ${followers.length}개 있어요. 삭제하면 그 리포트가 어떤 초안에서 시작했는지 볼 수 없어요.`);
    if (conv.reports.length === 1) warn.push('이 대화의 마지막 리포트라 대화도 함께 삭제돼요.');
    if (busy(r)) warn.push('만드는 중인 리포트예요. 생성을 멈추고 삭제해요.');
    if (r.fav) warn.push('즐겨찾기한 리포트라 즐겨찾기 목록에서도 빠져요.');
    openModal({
      title: `'${esc(reportName(r, true))}'을(를) 삭제할까요?`,
      body: `${warn.map(w => `<p class="warn-line">⚠ ${esc(w)}</p>`).join('')}<p>삭제하면 되돌릴 수 없어요.</p>`,
      actions: [{ label: '취소' }, { label: '삭제', kind: 'danger', fn: () => {
        const cur = parseRoute();
        const convGone = conv.reports.length === 1;
        deleteReport(cid, rid);
        toast('리포트를 삭제했어요.');
        if (cur.name === 'report' && cur.rid === rid) location.hash = convGone ? '#ai' : '#chat-' + cid;
        else render();
      } }]
    });
  }
  function confirmDeleteConv(cid) {
    const conv = findConv(cid);
    if (!conv) return;
    openModal({
      title: `'${esc(conv.title)}' 대화를 삭제할까요?`,
      body: `${conv.reports.some(r => r.fav) ? `<p class="warn-line">⚠ 즐겨찾기한 리포트 ${conv.reports.filter(r => r.fav).length}개가 즐겨찾기 목록에서도 빠져요.</p>` : ''}<p>리포트 ${conv.reports.length}개가 함께 삭제되고 되돌릴 수 없어요.</p>`,
      actions: [{ label: '취소' }, { label: '대화 삭제', kind: 'danger', fn: () => {
        deleteConv(cid);
        toast('대화를 삭제했어요.');
        const cur = parseRoute();
        if (cur.cid === cid) location.hash = '#ai'; else render();
      } }]
    });
  }
  function renameModal(label, value, onSave) {
    openModal({
      title: label,
      body: `<label class="field"><span class="small">이름</span><input class="input" id="rename-input" maxlength="30" value="${esc(value)}"></label>`,
      actions: [{ label: '취소' }, { label: '저장', kind: 'primary', fn: w => {
        const v = w.querySelector('#rename-input').value.trim();
        if (!v) return false;
        onSave(v); save(); render();
      } }]
    });
  }
  /* ================================================================
   * 7. Sidebar
   * ================================================================ */
  function renderSidebar() {
    const cur = parseRoute();
    const convs = [...S.convs].sort((a, b) => b.updatedTs - a.updatedTs);
    const shown = convs.slice(0, 5);
    const aiActive = ['ai', 'evidence', 'item'].includes(cur.name); // 도입 검토는 12/8부터 분석 도구 메뉴라 AI 소싱 선택 표시에서 뺌
    const isOpen = c => (c.id in S.open ? S.open[c.id] : cur.cid === c.id);
    const list = shown.map(c => {
      const open = isOpen(c);
      const reps = [...c.reports].sort((a, b) => b.no - a.no);
      return `<li class="conv ${open ? 'open' : ''}">
        <div class="conv-row ${cur.name === 'chat' && cur.cid === c.id ? 'active' : ''}">
          <button type="button" class="caret" data-toggle="${c.id}" aria-expanded="${open}" aria-label="${esc(c.title)} 리포트 ${open ? '접기' : '펼치기'}">${open ? '▾' : '▸'}</button>
          <a class="conv-link" href="#chat-${c.id}"><span class="conv-title">${esc(c.title)}</span><span class="conv-date">${esc(dayOf(c.updatedAt))}</span></a>
        </div>
        ${open ? `<ul class="rep-list">${reps.map(r => `<li class="rep ${cur.rid === r.id ? 'active' : ''}">
            <a href="#report-${c.id}-${r.id}">${busy(r) ? '<span class="spin" aria-label="만드는 중"></span>' : ''}<span>${esc(reportName(r))}</span></a></li>`).join('')}</ul>` : ''}
      </li>`;
    }).join('');
    const sb = document.getElementById('sidebar');
    const prevScroll = sb.querySelector('.conv-scroll') ? sb.querySelector('.conv-scroll').scrollTop : 0;
    sb.innerHTML = `
      <a class="brand" href="#ai"><b>프레시<span class="brand-mole">${FAMascot.mole(18, 'happy')}</span><br>어드벤처</b></a>
      <nav class="nav" aria-label="주 메뉴">
        <a href="#ai" class="nav-main ${aiActive ? 'active' : ''}"><svg class="nav-spark" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z"/><path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z"/></svg><span>AI 소싱</span></a>
        <div class="nav-group" role="group" aria-labelledby="ng-tools"><span class="nav-label" id="ng-tools">분석 도구</span>
          <a href="#intel" class="nav-subitem ${cur.name === 'intel' ? 'active' : ''}">상품 인텔리전스</a>
          <a href="#compare" class="nav-subitem ${cur.name === 'compare' ? 'active' : ''}">후보 비교</a>
          <a href="#review" class="nav-subitem ${cur.name === 'review' ? 'active' : ''}">도입 검토 <span class="nav-tag">2차 시연</span></a></div>
        <div class="nav-group" role="group" aria-labelledby="ng-keep"><span class="nav-label" id="ng-keep">즐겨찾기</span>
          <a href="#reports" class="nav-subitem ${cur.name === 'reports' ? 'active' : ''}">리포트</a>
          <span class="nav-subitem nav-later" aria-disabled="true" title="2차 시연에서 보여 줘요">도입 검토 기록 <span class="nav-tag">2차 시연</span></span></div>
        <a href="#history" class="conv-mobile ${cur.name === 'history' ? 'active' : ''}">기록</a>
      </nav>
      <div class="conv-section">
        <div class="conv-head">기록</div>
        ${convs.length ? `<div class="conv-scroll"><ul class="conv-list">${list}</ul></div>` : '<p class="small conv-empty">AI 소싱에서 질문하면 여기에 기록돼요.</p>'}
        <div class="conv-foot">
          <a class="conv-all ${cur.name === 'history' ? 'active' : ''}" href="#history">전체 보기 ›</a>
          <span class="nav-later small" aria-disabled="true" title="2차 시연에서 보여 줘요">도입 검토 기록 <span class="nav-tag">2차 시연</span></span>
        </div>
      </div>
      <nav class="nav nav-sub" aria-label="보조 메뉴"><a href="#help" class="${cur.name === 'help' ? 'active' : ''}">안내</a></nav>
      <div class="sidebar-foot"><div>데이터 기준월 <b>${D.meta.dataAsOf}</b> ${syn}</div></div>`;
    const sc = sb.querySelector('.conv-scroll');
    if (sc) sc.scrollTop = prevScroll;
  }

  /* ================================================================
   * 8. Screens
   * ================================================================ */
  const main = () => document.getElementById('main');
  let pendingCharts = [];

  /* ---- AI 소싱 ---- */
  function screenAI() {
    const m = S.mention ? findReport(S.mention.cid, S.mention.rid) : null;
    if (S.mention && !m) S.mention = null;
    const SIG_ICON = { surge: 'rocket', season: 'telescope', growth: 'chart_increasing' };
    const icon = {
      surge: '<path d="M5 19 19 5M9 5h10v10"/>',
      season: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
      growth: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
    };
    const head = sg => `<h3><img class="sig-icon" src="icons/${SIG_ICON[sg.id]}.png" alt="" width="28" height="28">${esc(sg.title)}</h3>`;
    const card = (sg, k) => `
      <button type="button" class="sig-card sig-${sg.id}" data-open="${sg.id}" data-pos="${k}" aria-label="${esc(sg.title)} 브리핑 상세 보기">
        ${head(sg)}
        ${sg.items.length ? `<ul class="sig-top">${sg.items.map((it, i) => `<li><span class="nm-wrap"><span class="nm">${esc(it.name)}</span>${gradeBadge(it.grade)}${sg.id === 'surge' ? shipBadge(it) : ''}</span><span class="sv">${esc(sg.val(it))}</span></li>`).join('')}</ul>`
          : '<span class="sig-empty">이번 주 해당 품목이 없어요</span>'}
      </button>`;
    const ORDER = ['surge', 'season', 'growth'];
    const open = S.expanded && sigById[S.expanded] ? sigById[S.expanded] : null;
    const posOf = id => Math.max(0, ORDER.indexOf(id));
    // Questions under the input follow the open briefing tab; collapsed = one per signal card.
    const chipQs = open ? open.questions : ORDER.map(id => sigById[id].questions[0]).filter(Boolean).concat(['지금 출하 중인 과일 보여 줘']);
    const cardsHtml = open
      ? `<section class="sig-expanded sig-${open.id}${S.tabSwitch ? ' no-anim' : ''}" data-pos="${posOf(open.id)}" aria-label="${esc(open.title)} 브리핑 상세">
          <div class="exp-top">
            <nav class="sig-tabs exp-tabs" aria-label="브리핑">${ORDER.concat(['gaps']).map(id => `<button type="button" class="${id === open.id ? 'active' : ''}" data-tab="${id}" ${id === open.id ? 'aria-current="true"' : ''}>${esc(sigById[id].title)}</button>`).join('')}</nav>
            <button type="button" class="btn sm" id="exp-close">× 닫기</button>
          </div>
          ${evidenceBody(open, true)}
        </section>`
      : ORDER.map((id, k) => card(sigById[id], k)).join('');
    main().innerHTML = `
      <div class="ai-page">
      <div class="brief-wrap">
      <div class="brief-mole" aria-hidden="true">${FAMascot.mole(180)}</div>
      <header class="page-intro mole-say">
        <h1>어떤 소싱 기회를 찾고 계신가요?</h1>
        <p>이번 주 브리핑을 확인하고, 궁금한 품목과 시장을 질문하세요.</p>
      </header>
      <svg class="brief-paws" viewBox="36 34 128 152" aria-hidden="true"><g fill="url(#fa-pink)"><ellipse cx="72" cy="137" rx="15" ry="8"/><ellipse cx="128" cy="137" rx="15" ry="8"/></g><path d="M62 132.5c1.6-3 4.8-4.6 8.6-4.6c-3 1.2-5 2.8-6 4.6z M118 132.5c1.6-3 4.8-4.6 8.6-4.6c-3 1.2-5 2.8-6 4.6z" fill="url(#fa-hl)" opacity=".8"/><path d="M66 139v4M72 140v4M78 139v4M122 139v4M128 140v4M134 139v4" stroke="#ba7a91" stroke-width="1.8" stroke-linecap="round"/></svg>
      <section class="brief-zone" aria-labelledby="zone-brief">
        <div class="zone-head"><h2 id="zone-brief" class="zone-label">이번 주 브리핑 ${infoBtn('brief', '이번 주 브리핑 설명')}</h2><span class="small">${esc(D.meta.briefingWeek)} 기준</span></div>
        ${infoPop('brief', '데이터를 근거로 찾은 이번 주 후보예요. 지금까지의 흐름이라, 앞으로의 판매와는 다를 수 있어요. 검색 관심도와 도매 거래량은 판매량이 아니에요. 그래서 이 목록은 구매 추천이 아니라, 살펴볼 후보예요.')}
        <p class="headline"><span class="spark" aria-hidden="true">✧</span> ${HEADLINE_HTML}</p>
        <div class="sig-cards ${open ? 'is-open' : ''}">${cardsHtml}</div>
        <p class="small zone-foot"><button type="button" class="as-link gaps-link" data-open-gaps>근거 보강이 필요한 품목 보기</button></p>
      </section>
      </div>

      <section class="ask-zone" aria-labelledby="zone-ask">
        <div class="zone-head"><h2 id="zone-ask" class="zone-label">질문하기 ${infoBtn('ask', '질문하기 설명')}</h2></div>
        ${infoPop('ask', '보내면 기록에 새 대화와 리포트 초안이 만들어져요. 초안은 리포트에 무엇을 담을지 보여 주는 구성안이고, [리포트 생성하기]를 눌러야 내용을 채워요.')}
        <div class="ask" id="ask">
          ${m ? `<div class="mention-row"><span class="mention-chip">@${esc(reportName(m, true))}<button type="button" id="mention-x" aria-label="멘션 지우기">×</button></span><span class="small">${esc(findConv(S.mention.cid).title)} 대화에 이어서 리포트를 만들어요</span></div>` : ''}
          ${m && (S.memos[m.id] || []).length ? `<div class="memo-chips"><span class="small">함께 보낼 수정 메모 ${S.memos[m.id].length}개</span>${S.memos[m.id].map(x => `<span class="memo-chip" title="${esc(memoLabel(x))}">${x.src ? `[${esc(x.src.label.split(' · ').slice(-1)[0])}]` : x.quote ? `“${esc(x.quote.length > 18 ? x.quote.slice(0, 18) + '…' : x.quote)}”` : '[전체]'} → ${esc(x.note)}<button type="button" data-memo-x="${x.id}" aria-label="메모 빼기">×</button></span>`).join('')}</div>` : ''}
          <div class="ask-field">
            <label for="q" class="sr-only">질문</label>
            <textarea id="q" rows="3" placeholder="예: 봄에 새로 들여올 만한 과일 뭐 있어?">${esc(S.draft)}</textarea>
          </div>
          ${S.ghost ? `<div class="suggest-line"><button type="button" id="suggest-fill">제안: ${esc(S.ghost)}</button><span class="small">눌러서 바꾸기</span><button type="button" class="link-x" id="suggest-x" aria-label="제안 닫기">×</button></div>` : ''}
          <div class="ask-row">
            <span class="small">${m ? '멘션을 지우면 새 대화로 시작해요' : ''}</span>
            <button type="button" class="btn primary send-btn" id="send">리서치 시작 ↑</button>
          </div>
        </div>
        <div class="ask-qs">
          <span class="small">${open ? `'${esc(open.title)}' 브리핑으로 질문하기` : '이번 주 브리핑으로 질문하기'}</span>
          <div class="chips ask-chips">${chipQs.map(q => `<button type="button" class="chip" data-ghost="${esc(q)}">${esc(q)}</button>`).join('')}</div>
        </div>
      </section>
      </div>`;
    bindAsk();
    const tip = document.getElementById('cursor-tip');
    main().querySelectorAll('[data-open]').forEach(c => {
      c.addEventListener('click', () => { tip.hidden = true; S.expanded = c.dataset.open; render(); const ex = main().querySelector('.sig-expanded'); ex && ex.focus && ex.setAttribute('tabindex', '-1'); ex && ex.focus({ preventScroll: true }); });
      c.addEventListener('mousemove', e => { tip.hidden = false; tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 16) + 'px'; });
      c.addEventListener('mouseleave', () => { tip.hidden = true; });
    });
    S.tabSwitch = false;
    main().querySelectorAll('[data-ghost]').forEach(b => b.addEventListener('click', () => {
      placeQuestion(b.dataset.ghost); S.flash = true; render();
      const t = document.getElementById('q'); t && t.scrollIntoView({ block: 'center' });
    }));
    main().querySelectorAll('[data-tab]').forEach(t => t.addEventListener('click', () => {
      if (t.dataset.tab === S.expanded) return;
      S.expanded = t.dataset.tab; S.tabSwitch = true; render();
      const nt = main().querySelector(`[data-tab="${t.dataset.tab}"]`); nt && nt.focus();
    }));
    const gl = main().querySelector('[data-open-gaps]');
    gl && gl.addEventListener('click', () => { S.expanded = 'gaps'; render(); });
    const xc = document.getElementById('exp-close');
    xc && xc.addEventListener('click', () => { const id = S.expanded; S.expanded = null; render(); const c = main().querySelector(`[data-open="${id}"]`); c && c.focus(); });

    const q = document.getElementById('q');
    const fill = () => {
      const doFill = () => { S.draft = S.ghost; S.ghost = null; render(); const t = document.getElementById('q'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); };
      if (S.mention) {
        openModal({ title: '멘션을 지우고 새 대화로 시작할까요?', body: '<p>신호 질문은 새 주제라서 새 대화로 시작하는 게 좋아요.</p>',
          actions: [{ label: '취소' }, { label: '새 대화로 시작', kind: 'primary', fn: () => { S.mention = null; setTimeout(doFill, 0); } }] });
      } else doFill();
    };
    q.addEventListener('input', () => { S.draft = q.value; });
    q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
    const sf = document.getElementById('suggest-fill'); sf && sf.addEventListener('click', fill);
    const sx = document.getElementById('suggest-x'); sx && sx.addEventListener('click', () => { S.ghost = null; render(); });
    main().querySelectorAll('[data-memo-x]').forEach(b => b.addEventListener('click', () => {
      const rid = S.mention && S.mention.rid; if (!rid) return;
      S.memos[rid] = (S.memos[rid] || []).filter(x => x.id !== b.dataset.memoX); save(); render();
    }));
    const mx = document.getElementById('mention-x'); mx && mx.addEventListener('click', () => { S.mention = null; render(); document.getElementById('q').focus(); });
    document.getElementById('send').addEventListener('click', send);
    if (S.flash) { document.getElementById('ask').classList.add('flash'); S.flash = false; q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }

  function send() {
    const pending = S.mention ? (S.memos[S.mention.rid] || []) : [];
    let text = (S.draft || '').trim();
    if (!text && pending.length) text = '수정 메모대로 고쳐 줘';
    if (!text) { toast('질문을 입력해 주세요.'); return; }
    let conv, r;
    if (S.mention && findReport(S.mention.cid, S.mention.rid)) {
      conv = findConv(S.mention.cid);
      const m = findReport(conv.id, S.mention.rid);
      r = addReport(conv, `@${reportName(m, true)} ${text}`, m.id, null, { memos: pending.slice() });
      delete S.memos[m.id];
    } else {
      ({ conv, r } = newConversation(text));
    }
    S.draft = ''; S.ghost = null; S.mention = null;
    save();
    location.hash = `#report-${conv.id}-${r.id}`;
  }

  /** Put a briefing question into the input (never sends). Existing text or a mention → offer it as a suggestion line instead. */
  function placeQuestion(text) {
    if (!S.mention && !(S.draft || '').trim()) { S.draft = text; S.ghost = null; }
    else S.ghost = text;
  }
  function suggestQuestion(text) {
    placeQuestion(text);
    S.expanded = null;
    S.flash = true;
    if (location.hash === '#ai') render(); else location.hash = '#ai';
  }

  /* ---- 근거 보기 ---- */
  function evidenceBody(sg, noQuestions) {
    const head = `<h2 class="ev-title">${esc(sg.title)}</h2>`;
    if (!sg.items.length && !sg.judge.length) {
      return `${head}<p class="small">기준: ${esc(sg.basis)}</p><div class="notice na">이번 주 해당 품목이 없어요. 이번 주에는 기준을 넘는 갑작스러운 관심 변화가 없다는 뜻이에요.</div>`;
    }
    let table = '', notes = '';
    if (sg.id === 'surge') {
      table = `<div class="table-wrap"><table><thead><tr><th>품목</th><th class="num">최근 2주 ÷ 직전 12주</th><th>출하 시즌</th><th class="num">관심 (다른 품목 대비, 3개월)</th><th>비고</th></tr></thead><tbody>
        ${sg.items.map(it => `<tr><td>${itemBadge(it)}</td><td class="num"><b class="pos">×${it.surge.toFixed(1)}</b></td>
          <td>${shipBadge(it) || '<span class="small">배지 없음</span>'} <span class="small">${esc(shipText(it))}${shipSrc(it) ? ' · ' + shipSrc(it) : ''}</span></td>
          <td class="num">${pct(it.relInterest)}</td>
          <td>${it.surge < SURGE_BOUNDARY ? `<span class="boundary" title="기준(${SURGE_MIN}배)에 가까워 다음 주 계산에서 빠질 수 있어요">경계 품목 ⓘ</span>` : ''}</td></tr>`).join('')}
        ${D.meta.surgeExcluded.length ? `<tr class="group-row"><td colspan="5">기준을 넘었지만 뺀 품목</td></tr>${D.meta.surgeExcluded.map(x => `<tr class="judge"><td>${esc(x.name)}</td><td class="num">×${x.ratio.toFixed(1)}</td><td colspan="3" class="small">${esc(x.reason)}</td></tr>`).join('')}` : ''}
        </tbody></table></div>`;
      notes = `<ul class="ev-notes">
        <li>예년 같은 주와 비교해 매년 반복되는 계절 상승을 빼고, 16개 품목 중앙값으로 나눠 다른 품목과 비교해요. 그래서 시즌 시작만으로는 급상승에 잡히지 않아요.</li>
        <li>선정 규칙: 최근 2주(${esc(D.meta.surgeRefWeeks)}) 평균이 직전 12주 평균의 ${SURGE_MIN}배 이상, 높은 순 최대 3개. 저검색량 품목은 빼요. 다 끝난 주만 써요.</li>
        <li>모든 품목의 관심이 예년보다 낮아서 "예년의 n배"로 읽으면 안 돼요. 배수는 다른 품목과 비교한 값의 변화예요.</li>
        <li>경계 품목: ${SURGE_MIN}~${SURGE_BOUNDARY}배 미만이라 다음 주 계산에서 빠질 수 있어요. 선정에는 영향이 없어요.</li>
        <li>배지는 출하 기준이에요. <b>제철</b>: ${esc(BADGE_HELP['제철'])} <b>제철 끝물</b>: ${esc(BADGE_HELP['제철 끝물'])} 연중 출하 품목과 시즌이 끝난 품목에는 붙지 않아요.</li>
        <li>왜 올랐는지(뉴스·가격 변동·방송 등)는 데이터에 없어요. 원인은 질문해서 근거 문서로 확인하세요. 관심 지수는 판매량이 아니에요.</li></ul>`;
    } else if (sg.id === 'growth') {
      table = `<div class="table-wrap"><table><thead><tr><th>품목</th><th class="num">시장 성장</th><th class="num">지속 관심 (3개월)</th><th class="num">관심 (작년 대비, 원래 값)</th><th>비고</th></tr></thead><tbody>
        ${sg.items.map(it => `<tr><td>${itemBadge(it)}</td><td class="num">${pct(it.marketGrowth)}</td><td class="num">${pct(it.relInterest)}</td><td class="num">${pct(it.yoyInterest)}</td><td>${isBoundary(it) ? '<span class="boundary" title="값이 0에 가까워 다음 계산에서 바뀔 수 있어요">경계 품목 ⓘ</span>' : ''}</td></tr>`).join('')}
        ${sg.judge.length ? `<tr class="group-row"><td colspan="5">판단할 수 없는 품목</td></tr>${sg.judge.map(it => `<tr class="judge"><td>${itemBadge(it)}</td><td class="num">${NA}</td><td class="num">${pct(it.relInterest)}</td><td class="num">${pct(it.yoyInterest)}</td><td class="small">${esc(it.naReason)}</td></tr>`).join('')}` : ''}
        </tbody></table></div>`;
      notes = `<ul class="ev-notes">
        <li>두 지표의 기간이 달라요: 시장 ${esc(D.meta.marketPeriod)} · 관심 ${esc(D.meta.interestPeriod)}</li>
        <li>16개 품목 모두 작년보다 클릭이 줄었어요(중앙값 ${pctText(D.meta.interestMedianYoY)}). 네이버 쇼핑 이용 방식이 바뀐 영향으로 보여, 다른 품목과 비교한 값으로 판단해요.</li>
        <li>경계 품목: 시장이나 관심이 +3%p 미만이라 값이 0에 가까워 다음 계산에서 바뀔 수 있어요. 선정에는 영향이 없어요.</li>
        <li>선정 규칙: 시장 성장 &gt; 0 이고 관심(다른 품목 대비) &gt; 0, 관심 높은 순 최대 3개. 시장 값이 없는 품목은 후보가 아니에요.</li></ul>`;
    } else if (sg.id === 'season') {
      table = `<div class="table-wrap"><table><thead><tr><th>품목</th><th>예년 상승 시작</th><th>시작까지</th><th>기준</th><th>출하 시기</th></tr></thead><tbody>
        ${sg.items.map(it => `<tr><td>${itemBadge(it)}</td><td>ISO ${it.onset.week}주</td><td><b>${esc(onsetText(it))}</b></td><td class="small">${esc(it.onset.basis)}</td>
          <td class="small">${esc(shipText(it))}${shipSrc(it) ? ' · ' + shipSrc(it) : ''}</td></tr>`).join('')}
        </tbody></table></div>`;
      notes = `<ul class="ev-notes">
        <li>카드는 관심(수요) 기준이에요. 관심이 출하보다 먼저 오르면 준비할 시간이 생겨요. 출하 시기는 [근거 보기]에만 보여 주고 배지는 붙이지 않아요.</li>
        <li>과거 연도의 상승 시작 주 중앙값이에요. 올해 수요를 예측하지 않아요. 4주 안이면 '지금 준비'로 보여요.</li>
        <li>단감·마늘은 검색이 쇼핑보다 먼저 올라서 검색 기준이에요. 해마다 시작 주가 일정하지 않은 품목(무·양파)은 빼요.</li></ul>`;
    } else if (sg.id === 'gaps') {
      table = `<div class="table-wrap"><table><thead><tr><th>품목</th><th>비어 있는 값</th><th>사유</th><th>영향</th></tr></thead><tbody>
        ${sg.items.map(it => `<tr><td>${itemBadge(it)}</td><td>${it.naReason ? '시장 성장률' : '시장 가격'}</td><td class="small">${esc(it.naReason || it.priceGap)}</td><td class="small">${it.naReason ? '등급 N/A · 거래 성장·관심 우위 판단 불가' : '변동성은 나머지 21개월로 계산'}</td></tr>`).join('')}
        </tbody></table></div>`;
      notes = '<ul class="ev-notes"><li>빈 값은 0으로 채우지 않아요. 근거가 확보되기 전에는 판단을 보류해요.</li></ul>';
    }
    const nid = 'ev-' + sg.id;
    return `${head}<p class="small">기준: ${esc(sg.basis)} ${notes ? infoBtn(nid, '기준 설명') : ''}</p>${notes ? infoPop(nid, notes) : ''}${table}
      <p class="small">출처: BS01 시장 지표 · NAVER 데이터랩 쇼핑인사이트(파생 지표) · KAMIS ${syn} · 검색 관심도와 도매 거래량은 판매량이 아니에요. 그래서 이 목록은 구매 추천이 아니라, 살펴볼 후보예요.</p>
      ${sg.questions.length && !noQuestions ? `<div class="ev-questions"><h3>이 신호로 질문하기 ${infoBtn('evq-' + sg.id, '질문 버튼 설명')}</h3>${infoPop('evq-' + sg.id, '누르면 AI 소싱 질문창에 들어가요. 보내야 실행돼요.')}${sg.questions.map(q => `<button type="button" class="q-btn" data-ask="${esc(q)}">${esc(q)}</button>`).join('')}
        </div>` : ''}`;
  }
  function screenEvidence(id) {
    const sg = sigById[id] || sigById.growth;
    main().innerHTML = `
      <div class="page-head"><div><a class="back" href="#ai">‹ AI 소싱으로</a><h1><img class="fx-ic" src="icons/magnifying_glass_tilted_left.png" alt="" width="30" height="30">근거 보기</h1>
        <div class="sub">${esc(D.meta.briefingWeek)} 기준 ${syn}</div></div></div>
      <nav class="sig-tabs" aria-label="신호">${SIGNALS.map(s => `<a href="#evidence-${s.id}" class="${s.id === sg.id ? 'active' : ''}" ${s.id === sg.id ? 'aria-current="page"' : ''}>${esc(s.title)}</a>`).join('')}</nav>
      <section class="card ev-card">${evidenceBody(sg)}</section>`;
    bindAsk();
  }
  function bindAsk() {
    main().querySelectorAll('[data-ask]').forEach(b => b.addEventListener('click', () => suggestQuestion(b.dataset.ask)));
    main().querySelectorAll('[data-item]').forEach(b => b.addEventListener('click', () => itemModal(b.dataset.item)));
  }

  /* ---- 품목 상세 ---- */
  function screenItem(id) {
    const it = byId[id];
    if (!it) { main().innerHTML = '<p class="empty">품목을 찾을 수 없어요.</p>'; return; }
    main().innerHTML = `
      <button type="button" class="back as-link" id="back">‹ 이전으로</button>
      <article class="card it-page">${itemDetailHtml(it, 'item-chart')}
        <div class="it-actions"><a class="btn" href="#review-${it.id}">도입 검토 ›</a><button type="button" class="btn primary" data-ask="${esc(it.name)}의 거래와 관심 근거를 보여 줘">이 품목으로 질문하기</button></div>
      </article>`;
    document.getElementById('back').addEventListener('click', () => (history.length > 1 ? history.back() : (location.hash = '#ai')));
    bindAsk();
    pendingCharts.push({ el: 'item-chart', items: [it] });
  }

  /* ---- 도입 시뮬레이션 (BS03 · 도입 검토 기록) — fe #30 이선진 화면 구성 (2026-12-10) ----
   * 입력을 바꾸면 스크롤 없이 결과가 바로 보이는 한 화면: 왼쪽 '내 가정', 오른쪽 ① 결론 ② 막대 ③ 지표 4개 ④ 매입가 변동.
   * 계산은 sim-calc.js(FASim)가 서버 대신 하고, 이 화면은 응답 값으로 그리기만 해요(금액·비율은 서버 계산 규칙).
   * 입력은 MD 가정만 받아요. KAMIS 값은 매입가 아래에 참고로만 보여 주고 자동으로 채우지 않아요.
   * 결과는 'MD 입력 가정에 따른 계산'이고 예측·추천이 아니에요. 등급·브리핑에는 쓰지 않아요. */
  const TODAY = new Date('2026-12-10T00:00:00');
  const SRC_OPTS = { P: ['경쟁몰 조사', '기존 판매가', '내 추정'], C: ['공급사 견적', '기존 거래 단가', '내 추정'], Q: ['비슷한 상품 실적', '내 추정'], F: ['견적', '내 추정'] };
  const STATUS = ['초안', '검토 중', '보류', '결재 요청'];
  const SIM_LABEL = { P: '판매가', C: '매입가', Q: '예상 판매량', F: '고정비' };
  const won0 = v => Math.round(v).toLocaleString('ko-KR') + '원';
  const pct1 = v => (v * 100).toFixed(1) + '%';
  const numS = v => (v < 0 ? '−' : '') + Math.round(Math.abs(v)).toLocaleString('ko-KR');
  const wonS = v => numS(v) + '원';
  const pctS = v => (v < 0 ? '−' : '') + (Math.abs(v) * 100).toFixed(1) + '%';
  const unitOf = it => (it.id === 'watermelon' ? '개' : 'kg');
  /** 확인할 점 ID → 화면 문장 (fe #30 선진님 표). P1·P7은 응답의 입력 이름을 앞에 붙여요. */
  const pointText = p => {
    const names = (p.inputs || []).map(k => SIM_LABEL[k]).join(', ');
    return { P1: `${names}: 내 추정이에요`, P2: '손익분기 판매율이 70% 이상이에요', P3: '판매가가 매입가 이하예요', P4: '모두 팔아도 손익분기에 못 미쳐요',
      P5: '매입가가 도매가와 30% 이상 차이 나요', P6: '소싱 등급이 N/A예요', P7: `${names}: 확인한 지 30일이 지났어요` }[p.id];
  };
  /** 서버가 가진 값(KAMIS 도매가, BS02 가격 지수 범위, 주의 문구)을 흉내 내는 자리. 시연: ?sim=error 서버 오류, ?sim=na 변동성 값 없음. */
  function simCtx(it) {
    const demo = new URLSearchParams(location.search).get('sim');
    const idxVals = D.months.map((_, k) => priceIndexAt(it, k)).filter(p => !p.na).map(p => p.idx);
    // KAMIS 도매가는 kg당(수박은 개당) 값이 와요. 합성 데이터는 원/kg뿐이라 수박은 '-'로 둬요.
    const kamis = { price: it.id === 'watermelon' ? null : it.priceLatest || null, month: D.months[23], sample: true };
    const idxOk = demo !== 'na' && idxVals.length >= 2;
    return { kamis, idx: idxOk ? { min: Math.min(...idxVals), max: Math.max(...idxVals) } : null,
      idxNa: '이 품목은 가격 변동성 값이 없어 매입가 변동을 계산하지 않았어요.' + (demo === 'na' ? ' (시연용 예시)' : ''),
      caution: it.bs02Caution ? '이 품목은 조사된 달이 적어 해석에 주의해 주세요.' : null,
      grade: it.grade, today: TODAY, fail: demo === 'error' && !S.simRetried };
  }
  const simRun = (it, a) => window.FASim.run(window.FASim.buildRequest(it, a, unitOf(it)), simCtx(it));

  /* 12/8: 도입 검토를 메뉴로 분리(#review). 리포트와 무관한 MD 기록이라 16개 품목 모두 고를 수 있음. 기본 품목 = 마지막으로 본 품목 → 최근 저장한 기록 → 첫 품목. */
  function screenReview(id) {
    if (!byId[id]) {
      const saved = Object.entries(S.reviews || {}).filter(([, v]) => v.versions && v.versions.length).sort((x, y) => (y[1].versions.length && y[1].versions[y[1].versions.length - 1].at || '').localeCompare(x[1].versions[x[1].versions.length - 1].at || ''));
      id = (S.reviewLast && byId[S.reviewLast]) ? S.reviewLast : saved.length ? saved[0][0] : ITEMS[0].id;
    }
    S.reviewLast = id;
    const it = byId[id], u = unitOf(it);
    const rec = S.reviews[id] || (S.reviews[id] = { draft: { P: '', C: '', Q: '', F: '', srcP: '경쟁몰 조사', srcC: '공급사 견적', srcQ: '내 추정', srcF: '견적', dateP: '', dateC: '', dateQ: '', dateF: '', opinion: '', status: '초안' }, versions: [] });
    const a = rec.draft;
    const unitText = k => (k === 'Q' ? u : k === 'F' ? '원' : `원/${u}`);
    const fmt = s => (/^\d+$/.test(s) ? (+s).toLocaleString('ko-KR') : s);
    const field = k => `
      <div class="sim-f" id="f-${k}">
        <label for="in-${k}">${SIM_LABEL[k]}${k === 'F' ? ' <i>선택</i>' : ''}</label>
        <div class="sim-box"><input id="in-${k}" inputmode="numeric" autocomplete="off" value="${esc(fmt(a[k] || ''))}" aria-describedby="m-${k}"><span>${unitText(k)}</span></div>
        <p class="sim-msg" id="m-${k}" hidden></p>
        ${k === 'C' ? '<p class="sim-kamis" id="sim-kamis"></p>' : ''}
        <details class="sim-meta"><summary id="s-${k}"></summary><div class="sim-srcrow">
          <select id="src-${k}" aria-label="${SIM_LABEL[k]} 출처">${SRC_OPTS[k].map(o => `<option ${a['src' + k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>
          <input type="date" id="date-${k}" max="2026-12-10" value="${esc(a['date' + k] || '')}" aria-label="${SIM_LABEL[k]} 확인 날짜"></div></details>
      </div>`;
    main().innerHTML = `
      <div class="page-head"><div><h1 class="menu-title"><img class="fx-ic" src="icons/abacus.png" alt="" width="30" height="30">도입 검토</h1><div class="sub">MD가 넣은 가정으로 손익분기를 계산하고, 의견과 함께 검토 기록으로 남겨요.</div></div><span class="small">데이터 기준월 ${D.meta.dataAsOf}</span></div>
      <div class="sim-page" id="review-doc">
        <section class="sim-in" aria-label="내 가정">
          <div class="sim-pick-row"><span class="small">품목 선택</span>
            <div class="sim-pick">${catPickerHtml({ pid: 'review', btnHtml: `<span class="picker-name">${esc(it.name)}</span>${gradeBadge(it.grade)}`, aria: '검토할 품목 고르기', opts: ITEMS, pool: null, current: it.id, catSub: '품목 없음', sub: x => { const v = (S.reviews[x.id] || {}).versions || []; return v.length ? `기록 v${v.length}` : '기록 없음'; } })}</div>
          </div>
          ${['P', 'C', 'Q', 'F'].map(field).join('')}
          <div class="sim-pts" id="sim-pts" aria-live="polite"></div>
        </section>
        <div class="sim-main">
          <div class="sim-top">
            <div class="sim-head" id="sim-head"></div>
            <button type="button" class="btn primary sim-save no-print" id="rv-save">의견 쓰고 저장</button>
          </div>
          <div class="sim-res" id="sim-out" aria-live="polite"></div>
        </div>
      </div>
      <section class="sim-rec no-print">
        <div class="rv-actions"><span class="small">${rec.versions.length ? `저장된 검토 기록 ${rec.versions.length}개 · 최근 v${rec.versions.length} (${esc(rec.versions[rec.versions.length - 1].at)}) · 상태 ${esc(rec.versions[rec.versions.length - 1].status)}` : '아직 저장한 검토 기록이 없어요'}</span>
          <div class="head-actions"><a class="btn sm" href="#intel-${it.id}">상품 인텔리전스</a><button type="button" class="btn sm" id="rv-print">1장 내보내기</button><button type="button" class="btn sm" id="rv-ask" ${rec.versions.length ? '' : 'disabled title="기록을 먼저 저장해 주세요"'}>이 기록으로 질문하기</button></div></div>
        ${rec.versions.length ? `<ul class="rv-versions">${rec.versions.slice().reverse().map(v => `<li><b>v${v.v}</b> ${esc(v.at)} · ${esc(v.status)} · ${v.summary}</li>`).join('')}</ul>` : ''}
        <p class="it-note">시뮬레이션 결과와 검토 상태는 소싱 등급·브리핑·정렬에 쓰지 않아요. AI는 입력값을 대신 만들거나 추정하지 않아요.</p>
      </section>`;

    const draw = () => {
      const res = simRun(it, a), ctx = simCtx(it);
      ['P', 'C', 'Q', 'F'].forEach(k => {
        const bad = res.state === 'invalid' && res.invalid.includes(k);
        document.getElementById('f-' + k).classList.toggle('err', bad);
        const m = document.getElementById('m-' + k);
        m.hidden = !bad; m.textContent = bad ? (k === 'F' ? '0 이상의 정수를 넣어 주세요.' : '1 이상의 정수를 넣어 주세요.') : '';
        const d = a['date' + k];
        document.getElementById('s-' + k).textContent = `${a['src' + k]} · ${d ? d.slice(5).replace('-', '.') + ' 확인' : '확인 날짜 없음'}`;
      });
      // KAMIS 도매가 (응답 값). 계산 전이면 서버가 가진 도매가만 보여 줌.
      const km = res.state === 'ok' ? res.kamis : ctx.kamis;
      document.getElementById('sim-kamis').innerHTML = !km || km.price === null ? 'KAMIS 도매가 -'
        : `KAMIS 도매가 ${won0(km.price)}/${u} (${km.month})${res.state === 'ok' && km.diff_pct !== null ? `, 입력값이 ${km.diff_pct === 0 ? '같음' : `${Math.abs(km.diff_pct * 100).toFixed(1)}% ${km.diff_pct < 0 ? '낮음' : '높음'}`}` : ''}${km.sample ? ' · 예시 값' : ''} · 시장 가격 ≠ 매입 원가`;
      const out = document.getElementById('sim-out'), ptsEl = document.getElementById('sim-pts');
      if (res.state !== 'ok') {
        ptsEl.innerHTML = '';
        document.getElementById('sim-head').innerHTML = res.state === 'error'
          ? '<p class="say">계산하지 못했어요. <button type="button" class="btn sm" id="sim-retry">다시 시도</button></p>'
          : `<p class="say">${res.state === 'invalid' ? '입력값을 확인해 주세요' : `${res.missing.map(k => SIM_LABEL[k]).join(', ')} 값을 넣으면 계산해요`}</p>`;
        out.innerHTML = '';
        const rt = document.getElementById('sim-retry'); if (rt) rt.onclick = () => { S.simRetried = true; draw(); };
        decorateBlocks({ screen: 'review', items: [it], title: `도입 검토 · ${it.name}`, key: `review:${it.id}` });
        return res;
      }
      const loss = res.profit < 0, sv = res.sensitivity;
      const rows = sv.na ? [] : [['낮을 때', sv.low], ['입력값', sv.base], ['높을 때', sv.high]];
      const max = Math.max(1, res.be_rate, ...rows.map(r => r[1].be_rate)), w = x => (x / max * 100).toFixed(3) + '%';
      const fo = res.order_amount / res.revenue, ff = (res.fixed_cost || 0) / res.revenue;
      const seg = (cls, l, x) => (x > 0 ? `<div class="sim-seg ${cls}" style="left:${w(l)};width:${w(x)}"></div>` : '');
      const bePos = res.be_rate / max * 100, right = bePos > 55;
      const amt = (label, val, sw, cls = '') => `<div><span>${sw ? `<i class="sim-sw ${sw}"></i>` : ''}${label}</span><b class="${cls}">${val}</b></div>`;
      const kpi = (label, val, cls = '', note = '') => `<div><span>${label}${note ? ` <small class="sim-note">${note}</small>` : ''}</span><b class="${cls}">${val}</b></div>`;
      const obj = u === '개' ? '개를' : 'kg을';
      // 결론 한 문장은 위쪽 줄(의견 쓰고 저장과 같은 줄)에. 고지 문구는 ⓘ 안에, 'MD 가정 계산' 표시는 늘 보이게(CLAUDE.md 규칙).
      document.getElementById('sim-head').innerHTML = `<p class="say">${loss ? `${numS(res.qty)}${obj} 모두 팔아도 ${wonS(-res.profit)} 모자라요` : `${numS(res.qty)}${u} 중 ${numS(res.be_qty)}${obj} 팔면 비용을 회수해요`}${infoBtn('sim-say', '계산 설명')}<span class="sim-label say-tag">MD 가정 계산</span></p>
        ${infoPop('sim-say', 'MD가 입력한 가정에 따른 계산이에요. 예측이나 추천이 아니에요.')}`;
      out.innerHTML = `
        <div class="sim-barwrap">
          <div class="sim-amts">${amt('예상 매출', wonS(res.revenue))}${amt('참고 초도 발주 금액', wonS(res.order_amount), 'order')}${amt('고정비', res.fixed_cost === null ? '미반영' : wonS(res.fixed_cost), 'fixed')}${amt(loss ? '예상 손해' : '예상 이익', wonS(res.profit), loss ? 'loss' : 'profit', loss ? 'neg' : '')}</div>
          <div class="sim-bar" role="img" aria-label="예상 매출 ${wonS(res.revenue)} 중 비용 ${wonS(res.cost)}, 손익분기 판매율 ${pctS(res.be_rate)}">
            ${seg('order', 0, fo)}${seg('fixed', fo, ff)}${loss ? seg('loss', 1, res.be_rate - 1) + `<div class="sim-end" style="left:${w(1)}"></div>` : seg('profit', res.be_rate, 1 - res.be_rate)}
          </div>
          <div class="sim-ax"><span class="sim-mk ${right ? 'r' : ''}" style="left:${bePos.toFixed(3)}%">손익분기 ${numS(res.be_qty)}${u}</span>${(loss ? max >= 1.5 : bePos < 80) ? `<span class="sim-full" style="left:${w(1)}">전량 판매 ${numS(res.qty)}${u}</span>` : ''}</div>
        </div>
        <div class="sim-kpis">${kpi('마진율', pctS(res.margin), res.margin <= 0 ? 'neg' : '', '고정비 반영 전')}${kpi('투자 수익률', pctS(res.roi), loss ? 'neg' : '')}${kpi('손익분기 판매량', numS(res.be_qty) + u)}${kpi('손익분기 판매율', pctS(res.be_rate), loss ? 'neg' : '')}</div>
        <div class="sim-var"><div class="sim-vh"><h2>매입가가 달라지면 손익분기는</h2><span class="small">최근 24개월 도매가 변동 폭 적용</span></div>
          ${sv.na ? `<p class="sim-na">${esc(sv.na)}</p>` : rows.map(([t, s], i) => `<div class="sim-vrow ${i === 1 ? 'me' : ''}"><p><span>${t}</span><b>${numS(s.price)}원/${u}</b><span>마진율 ${pctS(s.margin)} <small class="sim-note">고정비 반영 전</small> · ${numS(s.be_qty)}${u} (${pctS(s.be_rate)})</span></p><div class="sim-tr"><i style="width:${w(Math.min(s.be_rate, max))}"></i>${s.be_rate > 1 ? `<em style="left:${w(1)}"></em>` : ''}</div></div>`).join('')}
          ${sv.na ? (sv.caution ? `<p class="sim-foot"><b>${esc(sv.caution)}</b></p>` : '') : `<p class="sim-foot">입력한 매입가를 평소 가격으로 보고, 최근 24개월 도매가 변동 폭을 적용한 참고 계산이에요. 매입가를 예측한 값이 아니에요. 시세가 이미 높을 때 받은 견적이면 '높을 때' 값이 실제보다 크게 나올 수 있어요.${sv.caution ? ` <b>${esc(sv.caution)}</b>` : ''}</p>`}</div>
        <p class="sim-foot">매출·이익·투자 수익률: 가정한 수량을 모두 판매할 때, 수수료·배송비·폐기 손실은 반영하지 않은 계산이에요.<br>손익분기: 매입 금액과 고정비를 판매 매출로 회수하는 기준이에요. 참고 초도 발주: 확정 발주량이 아니에요.</p>`;
      ptsEl.innerHTML = `<h2>확인할 점</h2>${res.points.length ? `<ul>${res.points.map(p => `<li>${esc(pointText(p))}</li>`).join('')}</ul>` : '<p>해당하는 검토 포인트가 없어요. 도입해도 된다는 뜻은 아니에요.</p>'}`;
      decorateBlocks({ screen: 'review', items: [it], title: `도입 검토 · ${it.name}`, key: `review:${it.id}` });
      return res;
    };
    draw();
    ['P', 'C', 'Q', 'F'].forEach(k => {
      const inp = document.getElementById('in-' + k);
      inp.addEventListener('input', () => { a[k] = inp.value.replace(/[,\s]/g, ''); if (/^\d+$/.test(a[k])) inp.value = (+a[k]).toLocaleString('ko-KR'); save(); draw(); });
      document.getElementById('src-' + k).addEventListener('change', e => { a['src' + k] = e.target.value; save(); draw(); });
      document.getElementById('date-' + k).addEventListener('change', e => { a['date' + k] = e.target.value; save(); draw(); });
    });
    // [의견 쓰고 저장]: 의견·상태 입력창. 상태값과 규칙은 기존 도입 검토 기록과 같아요(결재 요청은 의견 필수, 결재 시스템과 연결되지 않음).
    document.getElementById('rv-save').addEventListener('click', () => openModal({
      title: '검토 기록 저장',
      body: `<label class="small" for="md-op"><b>MD 의견</b></label><textarea class="input md-op" id="md-op" rows="4" placeholder="예: 시즌 전 소량 테스트 후 확대 검토">${esc(a.opinion)}</textarea>
        <div class="md-row"><label class="small" for="md-st"><b>상태</b></label><select class="input" id="md-st">${STATUS.map(x => `<option ${a.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
        <p class="small">'결재 요청'은 상태 표시일 뿐이에요. 결재 시스템과 연결되지 않아요. 결재 요청은 의견을 먼저 적어야 해요.</p>`,
      actions: [{ label: '취소' }, { label: `기록 저장 (v${rec.versions.length + 1})`, kind: 'primary', fn: wrap => {
        const op = wrap.querySelector('#md-op').value, st = wrap.querySelector('#md-st').value;
        if (st === '결재 요청' && !op.trim()) { toast("'결재 요청'으로 저장하려면 MD 의견을 먼저 적어 주세요."); return false; }
        a.opinion = op; a.status = st;
        const res = draw();
        rec.versions.push({ v: rec.versions.length + 1, at: stamp(new Date()), status: op.trim() ? st : '초안', inputs: JSON.parse(JSON.stringify(a)),
          summary: res.state === 'ok' ? `마진율 ${pctS(res.margin)} · 손익분기 ${pctS(res.be_rate)} · 확인할 점 ${res.points.length}개` : '계산 전' });
        save(); toast(`도입 검토 기록 v${rec.versions.length}을 저장했어요.`); setTimeout(render, 0);
      } }]
    }));
    document.getElementById('rv-print').addEventListener('click', () => window.print());
    document.getElementById('rv-ask').addEventListener('click', () => {
      if (!rec.versions.length) { toast('기록을 먼저 저장해 주세요.'); return; }
      S.mention = null;
      suggestQuestion(`${it.name} 검토 기록도 넣어서 정리해 줘`);
    });
    initCmpPicker(document.getElementById('review-picker'), pid => { if (pid !== it.id) location.hash = '#review-' + pid; });
  }

  /* ---- 대화 ---- */
  function screenChat(cid) {
    const c = findConv(cid);
    if (!c) { main().innerHTML = '<div class="notice na">대화를 찾을 수 없어요. 삭제됐을 수 있어요. <a href="#history">기록 전체 보기</a></div>'; return; }
    const reps = [...c.reports].sort((a, b) => b.no - a.no);
    const nGen = reps.filter(r => !r.draft && !busy(r)).length, nDraft = reps.filter(r => r.draft).length;
    const stateOf = r => (busy(r) ? { k: 'busy', t: r.status === 'writing' ? '리포트 작성 중' : '초안 만드는 중' } : r.draft ? { k: 'draft', t: '초안' } : { k: 'done', t: '생성됨' });
    const memoN = r => (S.memos[r.id] || []).length;
    main().innerHTML = `
      <div class="crumb"><a href="#history">기록</a> › <b>${esc(c.title)}</b></div>
      <div class="page-head chat-head"><div><h1><img class="fx-ic" src="icons/speech_balloon.png" alt="" width="30" height="30">${esc(c.title)}</h1>
        <div class="chat-stats"><span>시작 ${esc(c.createdAt)}</span><span class="dotsep">·</span><span>리포트 <b>${reps.length}</b>개</span>
          <span class="stat-chip done">생성됨 ${nGen}</span><span class="stat-chip draft">초안 ${nDraft}</span></div></div>
        <div class="head-actions"><button type="button" class="btn" id="rename">이름 바꾸기</button><button type="button" class="btn danger-outline" id="del">대화 삭제</button></div></div>
      <ol class="rep-rows">${reps.map(r => { const st = stateOf(r); const parent = r.mentionOf ? findReport(c.id, r.mentionOf) : null; return `
        <li class="rep-row st-${st.k}${canFav(r) ? ' has-star' : ''}">
          <a class="rep-link" href="#report-${c.id}-${r.id}" aria-label="${esc(reportName(r))} 열기">
            <span class="rep-main">
              <span class="rep-top"><b class="rep-name">${r.draft ? '[초안] ' : ''}리포트 ${r.no}</b><span class="rep-sub">${esc(r.subtitle)}</span>${demoTag(r)}</span>
              <span class="rep-q">“${esc(r.question)}”</span>
              <span class="rep-meta">${r.mentionOf ? `<span class="rep-thread">↳ ${parent ? '리포트 ' + parent.no : '리포트 ' + esc(r.mentionNo) + '(삭제됨)'}에서 수정</span>` : '<span class="rep-thread first">첫 질문</span>'}${(r.memos || []).length ? `<span>반영 메모 ${r.memos.length}</span>` : ''}${memoN(r) ? `<span class="memo-n">담아 둔 메모 ${memoN(r)}</span>` : ''}<span>${esc(r.createdAt)}</span></span>
            </span>
            <span class="rep-state ${st.k}">${st.k === 'busy' ? '<span class="spin"></span>' : ''}${st.t}</span>
            <span class="rep-go" aria-hidden="true">›</span>
          </a>${starBtn(c, r, 'row-star')}
        </li>`; }).join('')}</ol>
      <p class="small">최신 리포트가 위에 있어요. 수정하려면 리포트를 열고 [리포트 수정하기]를 누르세요. 같은 대화에 새 리포트가 추가되고 원래 리포트는 남아요.</p>`;
    document.getElementById('rename').addEventListener('click', () => renameModal('대화 이름 바꾸기', c.title, v => { c.title = v; }));
    document.getElementById('del').addEventListener('click', () => confirmDeleteConv(c.id));
  }

  /* ---- 리포트 ---- */
  function stepsHtml(r) {
    const STEPS = stepsOf(r);
    const k = Math.min(STEPS.length, Math.floor((Date.now() - startOf(r)) / STEP_MS));
    return STEPS.map((s, i) => `<li class="${i < k ? 'done' : i === k ? 'run' : ''}"><span class="dot">${i < k ? '✓' : ''}</span>${s}</li>`).join('');
  }
  function updateSteps(r) { const ul = document.getElementById('steps'); if (ul) ul.innerHTML = stepsHtml(r); }

  const EXPORT_CSS = `body{font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;color:#1f2a24;max-width:880px;margin:32px auto;padding:0 20px;line-height:1.65;font-size:14px}
h1{font-size:22px;margin:4px 0}h2{font-size:16px;margin:26px 0 10px;padding-top:12px;border-top:1px solid #e5e7e0}
.small{font-size:12px;color:#5b6573}table{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0}th,td{border-bottom:1px solid #e5e7e0;padding:7px 10px;text-align:left;vertical-align:top}th{background:#f2f3ef;font-size:12px;color:#475569}
.num{text-align:right}.pos{color:#047857}.neg{color:#b91c1c}.exec{background:#f1f8ef;border:1px solid #dcefd8;border-radius:10px;padding:12px 14px}
.exec-head{font-size:15px;font-weight:600}.exec-tag{font-size:11px;font-weight:700;color:#fff;background:#15803d;border-radius:5px;padding:1px 7px;margin-right:6px}
.exec-list{list-style:none;padding:0;margin:0}.exec-list li{margin:4px 0}.rv{font-size:11px;font-weight:700;border-radius:999px;padding:1px 8px;border:1px solid}
.rv-first{color:#166534;background:#dcfce7;border-color:#bbf7d0}.rv-cond{color:#1e40af;background:#eff6ff;border-color:#bfdbfe}.rv-care{color:#92400e;background:#fffbeb;border-color:#fde68a}.rv-hold{color:#475569;background:#f1f5f9;border-color:#cbd5e1}
.grade{display:inline-block;min-width:24px;text-align:center;font-weight:700;font-size:12px;border-radius:5px;padding:1px 5px;border:1px solid}.grade-S{background:#d1fae5;color:#065f46;border-color:#6ee7b7}.grade-A{background:#dcfce7;color:#166534;border-color:#bbf7d0}.grade-B{background:#dbeafe;color:#1e40af;border-color:#bfdbfe}.grade-C{background:#fef3c7;color:#92400e;border-color:#fde68a}.grade-D{background:#fee2e2;color:#991b1b;border-color:#fecaca}.grade-NA{background:#f1f5f9;color:#475569;border:1px dashed #cbd5e1}
.src-note{font-size:11.5px;color:#5b6573}.caution-line{margin:4px 0;font-size:13px}.badge-caution{display:inline-block;font-size:11px;font-weight:700;color:#fff;background:#b91c1c;border-radius:5px;padding:0 7px;margin-right:6px}.conclusion{font-size:15px;font-weight:600}.notice{border-left:3px solid #16a34a;background:#ecfbe8;padding:8px 12px;border-radius:6px}
.season-band{display:inline-grid;grid-template-columns:repeat(12,14px);gap:2px;vertical-align:middle}.season-band.head i{font-style:normal;font-size:10px;color:#5b6573;text-align:center}.sb{display:inline-block;width:14px;height:12px;border-radius:3px;background:#f2f3ef;border:1px solid #e5e7e0}.sb.prep{background:#bbf7d0}.sb.peak{background:#80c074}.sb.onset{background:#48413f}.sb.peak.onset{background:linear-gradient(135deg,#48413f 50%,#80c074 50%)}
.season-row{display:flex;gap:8px;align-items:center;margin:3px 0}.season-row>span:first-child{width:56px;font-weight:600}.season-table>.season-band.head{margin-left:64px}
.chart svg{width:100%;height:auto}.chart .grid{stroke:#e5e7e0}.chart .axis{font-size:11px;fill:#5b6573}.chart-legend{font-size:12px}.chart-legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px}a{color:#15803d}`;

  function downloadModal(c, r) {
    openModal({
      title: '리포트 다운로드',
      body: `<p>보고용으로 내려받을 형식을 골라 주세요.</p>
        <ul class="plain"><li><b>PDF로 저장</b> — 인쇄 화면에서 'PDF로 저장'을 고르면 돼요. 결재 첨부에 알맞아요.</li>
        <li><b>HTML 파일</b> — 그래프가 들어간 파일 하나로 받아요. 메일로 보내면 브라우저에서 바로 열려요.</li></ul>
        <p class="small">메뉴·버튼·질문 카드는 빠지고 리포트 문서만 들어가요. 일부 미리보기 환경에서는 다운로드·인쇄가 막혀 있을 수 있어요.</p>`,
      actions: [{ label: '취소' }, { label: 'HTML 파일', fn: () => { setTimeout(() => downloadHtml(c, r), 0); } }, { label: 'PDF로 저장', kind: 'primary', fn: () => { setTimeout(() => window.print(), 50); } }]
    });
  }
  function downloadHtml(c, r) {
    const doc = document.getElementById('report-doc');
    if (!doc) return;
    const clone = doc.cloneNode(true);
    clone.querySelectorAll('a.item-link').forEach(a => a.replaceWith(document.createTextNode(a.textContent.replace(' ›', ''))));
    clone.querySelectorAll('img.fx-ic, .info-btn').forEach(e => e.remove());
    clone.querySelectorAll('.info-pop[hidden]').forEach(e => e.removeAttribute('hidden'));
    const title = `${c.title} — ${reportName(r)}`;
    const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${EXPORT_CSS}</style></head><body>${clone.innerHTML}</body></html>`;
    try {
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = `프레시어드벤처_${c.title}_리포트${r.no}.html`.replace(/[\\/:*?"<>|\s]+/g, '_');
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('HTML 파일을 내려받았어요.');
    } catch (e) { toast('이 환경에서는 다운로드할 수 없어요.'); }
  }

  /* ---- 수정 메모 (select text in a report → note → basket → edit all at once) ---- */
  function clearMemoFloats() { document.querySelectorAll('.memo-float').forEach(el => el.remove()); }
  function markQuotes(container, memos) {
    memos.filter(mm => mm.quote).forEach(mm => {
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const i = node.nodeValue.indexOf(mm.quote);
        if (i < 0 || node.parentNode.closest('mark')) continue;
        const range = document.createRange();
        range.setStart(node, i); range.setEnd(node, i + mm.quote.length);
        const mark = document.createElement('mark'); mark.className = 'memo-mark'; mark.title = '수정 메모: ' + mm.note;
        range.surroundContents(mark);
        break;
      }
    });
  }
  /* ---- 수정 메모 바구니 (12/8): 바구니는 하나, 리포트 하나에만 묶인다 (배달앱 장바구니처럼).
   * 리포트 화면은 문장 드래그, 상품 인텔리전스·후보 비교는 블록의 ✎ 버튼으로 담는다. ---- */
  const memoLabel = x => (x.src ? x.src.label : x.quote ? `“${x.quote}”` : '리포트 전체');
  function basketOf() {
    for (const c of S.convs) for (const r of c.reports) if ((S.memos[r.id] || []).length) return { c, r, list: S.memos[r.id] };
    return null;
  }
  function normalizeBasket() {
    const ids = Object.keys(S.memos).filter(rid => (S.memos[rid] || []).length);
    if (ids.length <= 1) return;
    const newest = ids.sort((a, b) => Math.max(...S.memos[b].map(m => parseInt(m.id.slice(1), 36) || 0)) - Math.max(...S.memos[a].map(m => parseInt(m.id.slice(1), 36) || 0)))[0];
    S.memos = { [newest]: S.memos[newest] };
  }
  /** Put a memo in the basket. If the basket belongs to another report, ask before emptying it. */
  function addMemo(c, r, memo, after, confirmed) {
    const b = basketOf();
    const push = () => {
      if (b && b.r.id !== r.id) S.memos = {};
      (S.memos[r.id] || (S.memos[r.id] = [])).push(Object.assign({ id: 'm' + Date.now().toString(36) }, memo));
      save(); toast(`${fullName(c, r)}에 수정 메모로 담았어요.`); after && after();
    };
    if (b && b.r.id !== r.id && !confirmed) {
      openModal({
        title: '다른 리포트의 메모가 담겨 있어요',
        body: `<p>바구니에는 한 리포트의 메모만 담을 수 있어요. 지금은 <b>${esc(fullName(b.c, b.r))}</b> <span class="small">${esc(b.r.subtitle)}</span>의 메모 ${b.list.length}개가 담겨 있어요.</p><p>바구니를 비우고 <b>${esc(fullName(c, r))}</b> <span class="small">${esc(r.subtitle)}</span>로 새로 담을까요?</p>`,
        actions: [{ label: '취소' }, { label: '비우고 새로 담기', kind: 'primary', fn: () => { setTimeout(push, 0); } }]
      });
      return;
    }
    push();
  }

  /** The one floating basket, on every screen. On a report page it can also take a whole-report memo for that report. */
  function mountBasket(here) {
    const b = basketOf();
    if (!b && !here) return;
    const owner = b || { c: here.c, r: here.r, list: [] };
    const other = b && here && b.r.id !== here.r.id;
    const el = document.createElement('div');
    el.className = 'memo-float memo-basket' + (S.basketOpen ? ' open' : '');
    const draw = () => {
      const L = owner.list;
      el.innerHTML = `<button type="button" class="basket-btn" aria-expanded="${!!S.basketOpen}">수정 메모 <b>${L.length}</b>${b ? `<span class="basket-for">${fullNameHtml(b.c, b.r)}</span>` : ''}</button>
        ${S.basketOpen ? `<div class="basket-panel" role="region" aria-label="수정 메모">
          <div class="bp-head"><b>수정 메모 ${L.length}개</b>
            <span class="bp-owner">${b ? `<a href="#report-${b.c.id}-${b.r.id}">${esc(fullName(b.c, b.r))}</a> <span class="small">${esc(b.r.subtitle)}</span>에 담겨요` : `${esc(fullName(here.c, here.r))}에 담겨요`}</span>
            <span class="small">한 번에 한 리포트의 메모만 담을 수 있어요.${here ? ' 문장을 드래그하면 그 부분 메모를 담을 수 있어요.' : ''}</span></div>
          ${other ? `<p class="bp-warn">지금 보는 리포트와 다른 리포트의 바구니예요. 여기서 메모를 담으면 바구니를 비우고 새로 담아요.</p>` : ''}
          ${here ? `<div class="bp-general"><label class="small" for="bp-general-input">${other ? '지금 보는 리포트' : '리포트'} 전체에 대한 메모</label>
            <textarea class="input" id="bp-general-input" rows="2" placeholder="예: 전체적으로 상사 보고용으로 더 짧게 정리해 줘"></textarea>
            <button type="button" class="btn sm bp-general-add">전체 메모 담기</button></div>` : ''}
          ${L.length ? `<ol class="bp-list">${L.map(x => `<li><span class="mq ${x.src ? 'mq-src' : x.quote ? '' : 'mq-all'}">${esc(memoLabel(x))}</span><textarea class="input" data-note="${x.id}" rows="2" aria-label="수정 방향">${esc(x.note)}</textarea><button type="button" class="link-x" data-del="${x.id}" aria-label="메모 삭제">삭제</button></li>`).join('')}</ol>
            <div class="bp-actions"><button type="button" class="btn sm bp-clear">비우기</button><button type="button" class="btn primary bp-send">메모 ${L.length}개로 수정하기</button></div>` : ''}</div>` : ''}`;
      el.querySelector('.basket-btn').onclick = () => { S.basketOpen = !S.basketOpen; draw(); };
      el.querySelectorAll('[data-del]').forEach(x => x.onclick = () => { S.memos[owner.r.id] = owner.list.filter(m => m.id !== x.dataset.del); save(); render(); });
      el.querySelectorAll('[data-note]').forEach(t => t.oninput = () => { const m = owner.list.find(y => y.id === t.dataset.note); if (m) { m.note = t.value; save(); } });
      const clr = el.querySelector('.bp-clear');
      clr && (clr.onclick = () => { S.memos = {}; save(); toast('바구니를 비웠어요.'); render(); });
      const ga = el.querySelector('.bp-general-add');
      ga && (ga.onclick = () => {
        const t = el.querySelector('#bp-general-input'); const note = t.value.trim();
        if (!note) { t.focus(); return; }
        addMemo(here.c, here.r, { quote: null, note }, render);
      });
      const send = el.querySelector('.bp-send');
      send && (send.onclick = () => { S.basketOpen = false; S.mention = { cid: owner.c.id, rid: owner.r.id }; S.ghost = null; S.flash = true; location.hash = '#ai'; });
    };
    document.body.appendChild(el);
    draw();
  }

  /** Report page: drag a sentence → ✎ 수정 메모 → note. */
  function setupMemos(c, r) {
    const box = document.getElementById('report-doc') || main().querySelector('.outline');
    if (!box) return;
    markQuotes(box, S.memos[r.id] || []);
    box.addEventListener('mouseup', () => setTimeout(() => {
      document.querySelectorAll('.memo-fab, .memo-pop').forEach(el => el.remove());
      const sel = window.getSelection();
      const text = sel ? sel.toString().replace(/\s+/g, ' ').trim() : '';
      if (!text || text.length < 2 || !sel.rangeCount || !box.contains(sel.anchorNode)) return;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      const fab = document.createElement('button');
      fab.type = 'button'; fab.className = 'memo-float memo-fab'; fab.textContent = '✎ 수정 메모';
      fab.style.left = Math.min(window.innerWidth - 120, rect.right + 6) + 'px'; fab.style.top = Math.max(8, rect.top - 38) + 'px';
      document.body.appendChild(fab);
      fab.onmousedown = e => e.preventDefault();
      fab.onclick = () => {
        fab.remove();
        const quote = text.length > 120 ? text.slice(0, 120) + '…' : text;
        const pop = document.createElement('div');
        pop.className = 'memo-float memo-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', '수정 메모');
        pop.style.left = Math.max(8, Math.min(window.innerWidth - 340, rect.left)) + 'px';
        pop.style.top = Math.min(window.innerHeight - 220, rect.bottom + 8) + 'px';
        pop.innerHTML = `<span class="mq">“${esc(quote)}”</span><textarea class="input" rows="3" placeholder="어떻게 고칠지 적어 주세요. 예: 수박은 빼고 참외로 바꿔 줘"></textarea>
          <div class="mp-actions"><button type="button" class="btn sm mp-cancel">취소</button><button type="button" class="btn sm primary mp-save">메모 담기</button></div>`;
        document.body.appendChild(pop);
        const ta = pop.querySelector('textarea'); ta.focus();
        pop.querySelector('.mp-cancel').onclick = () => pop.remove();
        pop.querySelector('.mp-save').onclick = () => {
          const note = ta.value.trim();
          if (!note) { ta.focus(); return; }
          pop.remove();
          addMemo(c, r, { quote: text.length > 120 ? text.slice(0, 120) : text, note }, render);
        };
        ta.addEventListener('keydown', e => { if (e.key === 'Escape') pop.remove(); });
      };
    }, 0));
  }

  /** 상품 인텔리전스·후보 비교: ✎ on each block (section, card, table, tile row, comparison row). */
  function memoTargets(items) {
    const out = [];
    S.convs.forEach(c => c.reports.forEach(r => {
      if (!r.run || r.run.oos || r.status === 'running') return;
      const ids = (r.run.ids || []).concat(r.run.na || []);
      const hit = items.filter(it => ids.includes(it.id)).length;
      if (hit) out.push({ c, r, hit });
    }));
    return out.sort((a, b) => (b.hit - a.hit) || (b.c.updatedTs - a.c.updatedTs) || (b.r.no - a.r.no));
  }
  /* [data-tip] 툴팁 (히트맵·계절성 달력 칸): 차트와 같은 툴팁(DESIGN §8.2). 브라우저 기본 title은 늦게 뜨거나 안 뜨는 환경이 있어요. */
  document.addEventListener('mouseover', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) window.FACharts.showTip(t.dataset.tip, e); });
  document.addEventListener('mousemove', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) window.FACharts.showTip(t.dataset.tip, e); });
  document.addEventListener('mouseout', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && !t.contains(e.relatedTarget)) window.FACharts.hideTip(); });

  function decorateBlocks(ctx) {
    const root = main();
    const blocks = [];
    const add = (el, label, mode, items) => { if (el && label) blocks.push({ el, label: label.trim(), mode, items }); };
    const h = el => { const x = el && el.querySelector(':scope > h3, :scope > .section-title h2, :scope > h2'); return x ? x.textContent.replace(/\s+/g, ' ').trim() : ''; };
    const hText = el => { const x = el && el.querySelector(':scope > h3.it-h'); return x ? [...x.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim() : ''; };
    if (ctx.screen === 'review') {
      // 도입 시뮬레이션 (fe #30): 입력 4칸, 결론, 막대, 지표 4개, 매입가 변동, 확인할 점에 메모를 붙일 수 있어요.
      // 입력칸(판매가·매입가 등)은 사용자가 직접 넣는 값이라 수정 메모 대상이 아니에요 (v0.7).
      add(root.querySelector('#review-doc .sim-head'), '결론', 'card');
      add(root.querySelector('#review-doc .sim-barwrap'), '매출·비용·이익 막대', 'corner');
      root.querySelectorAll('#review-doc .sim-kpis > div').forEach(d => add(d, `지표 · ${d.querySelector('span').textContent.trim()}`, 'tile'));
      add(root.querySelector('#review-doc .sim-var'), '매입가가 달라지면', 'corner');
      const pts = root.querySelector('#review-doc .sim-pts'); if (pts && pts.querySelector('h2')) add(pts, '확인할 점', 'corner');
    } else if (ctx.screen === 'intel') {
      root.querySelectorAll('section.intel-sec').forEach(sec => {
        const st = sec.querySelector(':scope > .section-title');
        const title = st ? st.querySelector('h2').textContent.trim() : '';
        // 섹션 제목(비즈니스 분석 등)은 수정 메모 대상이 아니에요 (v0.7).
        sec.querySelectorAll(':scope > .grid').forEach(g => {
          if (g.querySelector(':scope > .stat')) g.querySelectorAll(':scope > .stat').forEach(st2 => { const lb = st2.querySelector('.label'); add(st2, `${title} · ${lb ? lb.textContent.replace(/\s+/g, ' ').trim() : '숫자'}`, 'tile'); });
          else g.querySelectorAll(':scope > .card').forEach(cd => add(cd, h(cd) || `${title} 내용`, 'card'));
        });
        // 카드 이름은 맨 앞 소제목만 씀: 소싱 등급 카드는 중간의 '누락·제한된 근거' 소제목이 이름으로 붙었어요.
        sec.querySelectorAll(':scope > .card').forEach(cd => add(cd, cd.classList.contains('grid') ? `${title} 내용` : (cd.firstElementChild && cd.firstElementChild.tagName === 'H3' ? h(cd) : '') || title, 'card'));
        // AI 해석 (v0.7 `.ai-board`): 칸마다 메모 (핵심 발견·검토해 볼 이유·잠재 우려·추가로 필요한 정보·다음 조사 단계 제안).
        sec.querySelectorAll(':scope > .ai-board > div').forEach(d => add(d, `${title} · ${h(d) || '내용'}`, 'tile'));
        sec.querySelectorAll(':scope > div > .card.hm-card, :scope > div > .card.season-cal').forEach(cd => add(cd, `${title} · ${h(cd)}`, 'card'));
      });
    } else {
      const tw = root.querySelector('#cmp-body .table-wrap');
      if (tw) {
        add(tw, '비교표', 'corner');
        const cs = ctx.items;
        tw.querySelectorAll('thead th.cmp-col').forEach((th, k) => cs[k] && add(th, `비교표 · ${cs[k].name} 열`, 'head', [cs[k]]));
        tw.querySelectorAll('tbody tr').forEach(tr => {
          const th = tr.querySelector('th[scope="row"]'); if (!th) return;
          const metric = th.textContent.trim();
          add(th, `비교표 · ${metric}`, 'row');
          tr.querySelectorAll('td.cmp-col').forEach((td, k) => cs[k] && add(td, `비교표 · ${metric} · ${cs[k].name}`, 'cell', [cs[k]]));
        });
      }
      root.querySelectorAll('#cmp-body .cmp-hist-body').forEach(cd => {
        add(cd, '리서치 이력 비교', 'card');
        cd.querySelectorAll('.cmp-history tbody tr').forEach(tr => { const a = tr.querySelector('td a'); if (a) add(tr.querySelector('td:last-child'), `리서치 이력 비교 · ${a.textContent.trim()}`, 'hrow'); });
      });
      root.querySelectorAll('#cmp-body .grid .chart-card').forEach(cd => add(cd, h(cd), 'card'));
      root.querySelectorAll('#cmp-body .hm-card').forEach(cd => {
        add(cd, '월별 가격 지수', 'card');
        cd.querySelectorAll('tbody th.hm-name').forEach((th, k) => ctx.items[k] && add(th, `월별 가격 지수 · ${ctx.items[k].name}`, 'row', [ctx.items[k]]));
      });
    }
    const b = basketOf();
    blocks.forEach(bl => {
      if (bl.el.querySelector(':scope > .block-memo')) return; // 이미 달린 블록(도입 검토는 입력할 때마다 일부만 다시 그림)
      const key = ctx.key + '|' + bl.label;
      const n = b ? b.list.filter(m => m.src && m.src.key === key).length : 0;
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'block-memo' + (n ? ' has' : '');
      btn.innerHTML = n ? `✎ <span>메모 ${n}</span>` : '✎';
      btn.title = `'${bl.label}'에 수정 메모 달기`;
      btn.setAttribute('aria-label', `${bl.label} 수정 메모${n ? ` (${n}개 담김)` : ''}`);
      bl.el.classList.add('memo-block', 'mb-' + bl.mode);
      if (bl.mode === 'title' || bl.mode === 'row' || bl.mode === 'head') bl.el.appendChild(btn); else bl.el.prepend(btn);
      btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); blockMemoPop(ctx, bl, key, btn); });
    });
  }
  function blockMemoPop(ctx, bl, key, anchor) {
    document.querySelectorAll('.memo-pop').forEach(el => el.remove());
    const its = bl.items || ctx.items;
    const targets = memoTargets(its);
    const b = basketOf();
    const inBasket = b && targets.find(t => t.r.id === b.r.id);
    const label = `${ctx.title} · ${bl.label}`;
    const rect = anchor.getBoundingClientRect();
    const pop = document.createElement('div');
    pop.className = 'memo-float memo-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', '수정 메모');
    pop.style.left = Math.max(8, Math.min(window.innerWidth - 348, rect.right - 340)) + 'px';
    pop.style.top = Math.max(8, Math.min(window.innerHeight - 300, rect.bottom + 6)) + 'px';
    const opt = t => `<option value="${t.c.id}:${t.r.id}">${esc(fullName(t.c, t.r))} · ${esc(t.r.subtitle)} (${esc(dayOf(t.r.createdAt))})</option>`;
    pop.innerHTML = `<span class="mq mq-src">${esc(label)}</span>
      ${!targets.length ? `<p class="mp-refuse"><b>${esc(names(its))}${josa(its[its.length - 1].name, '이', '가')} 나온 리포트가 없어 메모를 담을 수 없어요.</b>
          <span class="small">수정 메모는 리포트를 고칠 때 쓰여요. AI 소싱에서 ${esc(names(its))}${josa(its[its.length - 1].name, '이', '가')} 들어간 질문으로 리포트를 먼저 만들어 주세요.</span></p>`
        : inBasket ? `<p class="mp-target">담을 리포트 <b>${esc(fullName(b.c, b.r))}</b> <span class="small">${esc(b.r.subtitle)}</span> <span class="small">(바구니)</span></p>`
        : `<label class="mp-target"><span class="small">담을 리포트${its.length > 1 ? ' (고른 품목이 나온 리포트)' : ` (${esc(its[0].name)}이(가) 나온 리포트)`}</span>
            <select class="input" id="mp-report">${targets.map(opt).join('')}</select></label>
           ${b ? `<p class="bp-warn">바구니에 <b>${esc(fullName(b.c, b.r))}</b>의 메모 ${b.list.length}개가 있어요. 담으면 바구니를 비우고 새로 담아요.</p>` : ''}`}
      ${targets.length ? `<textarea class="input" rows="3" placeholder="어떻게 고칠지 적어 주세요. 예: 이 그래프 내용을 리포트 비즈니스 분석에 넣어 줘"></textarea>
      <div class="mp-actions"><button type="button" class="btn sm mp-cancel">취소</button><button type="button" class="btn sm primary mp-save">${b && !inBasket ? '비우고 담기' : '메모 담기'}</button></div>`
      : '<div class="mp-actions"><button type="button" class="btn sm mp-cancel">닫기</button><button type="button" class="btn sm primary mp-ask">AI 소싱에서 질문하기</button></div>'}`;
    document.body.appendChild(pop);
    const close = () => { pop.remove(); bl.el.classList.remove('memo-on'); document.removeEventListener('pointerdown', outside); };
    const outside = e => { if (!pop.contains(e.target) && e.target !== anchor) close(); };
    setTimeout(() => document.addEventListener('pointerdown', outside), 0);
    bl.el.classList.add('memo-on');
    pop.querySelector('.mp-cancel').onclick = close;
    const ask = pop.querySelector('.mp-ask');
    if (ask) ask.onclick = () => { close(); S.mention = null; suggestQuestion(`${names(its)} 알아봐 줘`); };
    const ta = pop.querySelector('textarea');
    if (!ta) return;
    ta.focus();
    ta.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    pop.querySelector('.mp-save').onclick = () => {
      const note = ta.value.trim();
      if (!note) { ta.focus(); return; }
      let t = inBasket;
      if (!t) { const [cid, rid] = pop.querySelector('#mp-report').value.split(':'); t = targets.find(x => x.c.id === cid && x.r.id === rid); }
      close();
      addMemo(t.c, t.r, { quote: null, note, src: { key, label, screen: ctx.screen } }, render, true);
    };
  }

  function screenReport(cid, rid) {
    const c = findConv(cid), r = findReport(cid, rid);
    if (!r) { main().innerHTML = '<div class="notice na">리포트를 찾을 수 없어요. 삭제됐을 수 있어요. <a href="#history">기록 전체 보기</a></div>'; return; }
    const running = busy(r);
    const writing = r.status === 'writing';
    const actions = running ? '' :
      `<button type="button" class="btn" id="edit">리포트 수정하기</button>${r.draft ? '<button type="button" class="btn primary" id="gen">리포트 생성하기</button>' : (r.run.oos ? '' : '<button type="button" class="btn primary" id="dl">다운로드</button>')}`;
    const trash = `<button type="button" class="btn icon-btn danger-outline" id="del" aria-label="리포트 삭제" title="리포트 삭제"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>`;
    const charts = [];
    main().innerHTML = `
      <div class="report-top">
        <div class="crumb"><a href="#history">기록</a> › <a href="#chat-${c.id}">${esc(c.title)}</a> › <b>${esc(reportName(r, true))}</b></div>
        <div class="head-actions">${actions}${trash}</div>
      </div>
      <div class="page-head"><div><h1 class="rtitle">${esc(reportName(r, true))} · <button type="button" class="subtitle-edit" id="subtitle" title="클릭해서 부제 수정">${esc(r.subtitle)}<span class="pen" aria-hidden="true">✎</span></button>${starBtn(c, r, 'title-star')}</h1>
        <div class="sub">${writing ? '리포트 작성 중' : running ? '초안 만드는 중' : r.draft ? '초안 · 리포트에 들어갈 구성안이에요' : '생성된 리포트'} · ${esc(r.createdAt)} ${syn} ${demoTag(r)}</div></div>
        <span class="status ${r.draft ? 'draft' : 'done'}">${writing ? '작성 중' : running ? '탐험 중' : r.draft ? '초안' : '생성됨'}</span></div>
      <div class="card q-card q-green"><span class="q-label">질문</span><p class="q-text">“${esc(r.question)}”</p>
        ${r.run.oos ? '' : `<div class="table-wrap q-table"><table><thead><tr><th>항목</th><th>내용</th></tr></thead><tbody>
          <tr><td>이렇게 이해했어요</td><td><b>${esc(r.run.label)}</b></td></tr>
          ${r.mentionOf ? `<tr><td>이어받은 리포트</td><td>${findReport(cid, r.mentionOf) ? '@' + esc(reportName(findReport(cid, r.mentionOf), true)) : '@리포트 ' + esc(r.mentionNo) + ' (삭제됨)'}</td></tr>` : ''}
          ${(r.memos || []).length ? `<tr><td>반영한 수정 메모</td><td><ul class="memo-applied">${r.memos.map(x => `<li>${x.src ? `<span class="mq mq-src">${esc(x.src.label)}</span>` : x.quote ? `<span class="mq">“${esc(x.quote)}”</span>` : '<span class="mq mq-all">리포트 전체</span>'} → ${esc(x.note)}${/수치|숫자|값이|틀렸|틀린/.test(x.note) ? '<span class="memo-warn">숫자는 데이터 값이라 바꾸지 않아요. 출처를 확인해 주세요.</span>' : ''}</li>`).join('')}</ul></td></tr>` : ''}
          <tr><td>관찰 기간</td><td>거래 ${esc(D.meta.marketPeriod)} · 관심 ${esc(D.meta.interestPeriod)}</td></tr>
        </tbody></table></div>`}</div>
      ${running ? `<section class="card explore" aria-live="polite"><div class="explore-head"><div><b>${writing ? '리포트를 작성하고 있어요…' : '탐험 중…'}</b><div class="small">${writing ? '초안 구성대로 10개 섹션의 내용을 채우고 있어요.' : '질문을 해석하고 리포트에 무엇을 담을지 구성하고 있어요.'} 다른 화면으로 가도 계속 진행돼요.</div></div></div>${FAMascot.dig(stepsOf(r).length, startOf(r), stepsOf(r).length * STEP_MS)}<ul class="steps" id="steps" style="--n:${stepsOf(r).length}">${stepsHtml(r)}</ul></section>`
        : r.draft && !r.run.oos ? draftOutline(r) : `<article class="report-doc" id="report-doc">
            <header class="print-head"><span class="small">프레시 어드벤처 소싱 검토 리포트</span><h1>${esc(c.title)} — ${esc(reportName(r))}</h1>
              <span class="small">작성 ${esc(r.createdAt)} · 데이터 기준월 ${esc(D.meta.dataAsOf)}</span></header>
            ${reportSections(r, charts)}</article>`}`;
    charts.forEach(ch => pendingCharts.push({ el: ch.id, items: ch.items }));

    document.getElementById('del').addEventListener('click', () => confirmDeleteReport(cid, rid));
    document.getElementById('subtitle').addEventListener('click', e => {
      const btn = e.currentTarget;
      const inp = document.createElement('input');
      inp.className = 'input subtitle-input'; inp.value = r.subtitle; inp.maxLength = 30;
      inp.setAttribute('aria-label', '리포트 부제');
      btn.replaceWith(inp); inp.focus(); inp.select();
      let done = false;
      const finish = ok => {
        if (done) return; done = true;
        const v = inp.value.trim();
        if (ok && v && v !== r.subtitle) { r.subtitle = v; save(); toast('부제를 바꿨어요.'); }
        render();
      };
      inp.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.isComposing) finish(true); else if (ev.key === 'Escape') finish(false); });
      inp.addEventListener('blur', () => finish(true));
    });
    const ed = document.getElementById('edit');
    ed && ed.addEventListener('click', () => {
      const go = () => { S.mention = { cid, rid }; S.ghost = null; S.flash = true; location.hash = '#ai'; };
      if (S.mention && S.mention.rid !== rid) {
        openModal({ title: '멘션을 바꿀까요?', body: `<p>질문창에 이미 다른 리포트 멘션이 있어요. '${esc(reportName(r, true))}'로 바꿀까요?</p>`, actions: [{ label: '취소' }, { label: '바꾸기', kind: 'primary', fn: () => { setTimeout(go, 0); } }] });
      } else go();
    });
    if (!running) setupMemos(c, r);
    main().querySelectorAll('[data-sim-save]').forEach(b => b.addEventListener('click', () => {
      const f = b.closest('[data-sim-form]'), v = {};
      f.querySelectorAll('input[data-k]').forEach(i => { v[i.dataset.k] = i.value.replace(/[^\d.]/g, ''); });
      if (!v.P || !v.C || !v.Q) { toast('판매가·매입가·판매량을 모두 넣어 주세요.'); return; }
      r.sim = { itemId: r.sim.itemId, source: 'draft', inputs: { ...v, srcP: '초안에서 입력', srcC: '초안에서 입력', srcQ: '초안에서 입력', srcF: '초안에서 입력' } };
      save(); toast('가정값으로 계산했어요.'); render();
    }));
    const dl = document.getElementById('dl');
    dl && dl.addEventListener('click', () => downloadModal(c, r));
    const gen = document.getElementById('gen');
    gen && gen.addEventListener('click', () => { r.draft = false; r.status = 'writing'; r.writeStartedAt = Date.now(); save(); render(); renderSidebar(); });
  }

  /* ---- 전체 보기 ---- */
  function screenHistory() {
    main().innerHTML = `
      <div class="page-head"><div><h1 class="menu-title"><img class="fx-ic" src="icons/spiral_notepad.png" alt="" width="30" height="30">기록</h1><div class="sub">AI 소싱에서 시작한 대화와 그 대화에서 만든 리포트예요. 도입 검토 기록은 2차 시연부터 여기에 쌓여요.</div></div></div>
      <label class="field search"><span class="sr-only">대화 검색</span><input class="input" id="hist-q" placeholder="대화 이름이나 질문으로 찾기" value="${esc(S.histQ || '')}"></label>
      <div id="hist-list"></div>`;
    const draw = () => {
      const qv = (S.histQ || '').trim();
      const convs = [...S.convs].sort((a, b) => b.updatedTs - a.updatedTs)
        .filter(c => !qv || c.title.includes(qv) || c.reports.some(r => r.question.includes(qv)));
      document.getElementById('hist-list').innerHTML = convs.length ? `<div class="table-wrap"><table>
        <thead><tr><th>대화</th><th class="num">리포트</th><th>최근</th><th><span class="sr-only">작업</span></th></tr></thead>
        <tbody>${convs.map(c => `<tr><td><a href="#chat-${c.id}">${esc(c.title)}</a><div class="small">${esc(c.reports[0] ? c.reports[0].question : '')}</div></td>
          <td class="num">${c.reports.length}개 (초안 ${c.reports.filter(r => r.draft).length})</td><td>${esc(c.updatedAt)}</td>
          <td class="row-actions"><button type="button" class="btn sm" data-rn="${c.id}">이름 바꾸기</button><button type="button" class="btn sm danger-outline" data-dc="${c.id}">삭제</button></td></tr>`).join('')}</tbody></table></div>`
        : qv ? '<div class="notice na">찾는 대화가 없어요.</div>' : `<div class="empty-scene">${FAMascot.empty()}<p>아직 대화가 없어요. <a href="#ai">AI 소싱</a>에서 질문하면 여기에 기록돼요.</p></div>`;
      document.querySelectorAll('[data-rn]').forEach(b => b.addEventListener('click', () => { const c = findConv(b.dataset.rn); renameModal('대화 이름 바꾸기', c.title, v => { c.title = v; }); }));
      document.querySelectorAll('[data-dc]').forEach(b => b.addEventListener('click', () => confirmDeleteConv(b.dataset.dc)));
    };
    document.getElementById('hist-q').addEventListener('input', e => { S.histQ = e.target.value; draw(); });
    draw();
  }

  /* ---- 상품 인텔리전스 / 후보 비교 (이전 프로토타입 화면을 v2 품목 데이터로 옮김, 12/8) ----
   * Display only: every value comes from FA_DATA. Grade positions reuse RANKS (placeholder until PTS §8). */
  const tile = (label, value, foot) => `<div class="stat"><div class="label">${label}</div><div class="value">${value}</div><div class="foot">${foot}</div></div>`;
  const reportsWith = it => {
    const out = [];
    S.convs.forEach(c => c.reports.forEach(r => { if (r.run && (r.run.ids || []).includes(it.id)) out.push({ c, r, rank: r.run.ids.indexOf(it.id) + 1 }); }));
    return out.sort((a, b) => (b.c.updatedTs - a.c.updatedTs) || (b.r.no - a.r.no));
  };
  /* 12/8 팀 결정: 같은 카테고리끼리만 비교하는 규칙은 없앰. 후보 추가는 대분류(과일·채소) → 품목 2단계 선택만 유지. */
  /* 상품 인텔리전스 — 이전 프로토타입 화면 구성(헤더·비즈니스·마케팅·등급 근거·AI 해석·리서치 이력·근거 문서)을 v2 품목 데이터로. */
  const SRC = Object.fromEntries((D.sources || []).map(s => [s.id, s]));
  const srcTag = id => (id && SRC[id] ? `<span class="tag src" title="${esc(SRC[id].status)}">${esc(SRC[id].name)}</span>` : '<span class="tag">출처 없음</span>');
  const num0 = v => (v === null || v === undefined ? NA : Math.round(v).toLocaleString('ko-KR'));
  const ival = it => [RANKS.growth(it), RANKS.interest(it), RANKS.stable(it)];
  const scoreOf = r => (r ? Math.round((r.of - r.n) / (r.of - 1) * 100) : null);
  const GRADED = ITEMS.filter(i => i.grade !== 'N/A');
  const composite = it => { const s = ival(it).map(scoreOf).filter(v => v !== null); return s.length === 3 ? Math.round(s.reduce((a, b) => a + b, 0) / 3) : null; };
  const evidenceState = it => (it.grade === 'N/A' ? '부족' : evidenceGaps(it).length ? '보강 필요' : '충분');
  function evidenceGaps(it) {
    const gaps = [];
    if (it.naReason) gaps.push(it.naReason);
    if (it.priceGap) gaps.push(it.priceGap + ' — 변동성은 나머지 달로 계산');
    if (!it.docs.some(d => d.type === '시장 리포트')) gaps.push('시장 리포트 근거 없음: 규격·표시 문서만 연결됨');
    return gaps;
  }
  function aiNotes(it) {
    const find = [], why = [], concern = [];
    if (it.grade === 'N/A') find.push(`필요한 값이 비어 있어 정량 비교가 어려워요. 관심(다른 품목 대비 ${pctText(it.relInterest)})만 볼 수 있어요.`);
    else find.push(`거래 성장 ${pctText(it.marketGrowth)}, 관심(다른 품목 대비) ${pctText(it.relInterest)}, 가격 변동성 ${it.volatility.toFixed(1)}%예요.`);
    if (it.grade !== 'N/A') {
      if (it.marketGrowth >= 5) why.push(`거래 성장(${pctText(it.marketGrowth)})이 16개 품목 중 높은 편이에요.`);
      if (it.relInterest >= 5) why.push(`관심이 다른 품목보다 ${pctText(it.relInterest)} 높아요.`);
      if (it.volatility < 15) why.push(`가격 변동성(${it.volatility.toFixed(1)}%)이 낮아 가격 흐름이 안정적이에요.`);
    }
    if (it.surge) why.push(`최근 2주 관심이 다른 품목보다 갑자기 늘었어요(${surgeText(it)}).`);
    if (it.ship.type === 'season') concern.push(`출하가 ${it.ship.start}~${it.ship.end}월에 몰려요. 그 밖의 달 공급 계획을 확인해요.`);
    it.concerns.forEach(x => concern.push(x + '.'));
    if (!why.length) why.push(it.grade === 'N/A' ? '근거가 채워지면 다시 평가할 수 있어요.' : '두드러진 강점 지표는 없어요. 비교용 참고 품목으로 볼 수 있어요.');
    if (!concern.length) concern.push('눈에 띄는 우려 지표는 없어요.');
    return { find, why, concern };
  }

  /* 12/8: 상품 인텔리전스·후보 비교는 리포트에 나온 품목만 고를 수 있다(LLM 리포트가 주 기능). 12/9: 이번 주 신호 카드 품목도 포함 (main #82). */
  /* 12/8: 기본은 최근 7일 리포트(즐겨찾기는 기간 무관)의 품목. 지우지 않고 보여 주는 범위만 줄인다. [이전 리포트 품목도 보기]로 전체. */
  const POOL_DAYS = 7;
  function reportAgeDays(r) {
    if (r.at) return (Date.now() - r.at) / 864e5;            // 직접 만든 리포트: 실제 경과 시간
    const m = String(r.createdAt).match(/^(\d{1,2})\/(\d{1,2})/); // 시연 데이터: 시연 기준일(12/7) 대비
    if (!m) return 0;
    const d = new Date(TODAY.getFullYear(), +m[1] - 1, +m[2]);
    return Math.max(0, Math.floor((TODAY - d) / 864e5));
  }
  const inWindow = r => r.fav || reportAgeDays(r) < POOL_DAYS;
  function reportPool(all) {
    const m = new Map();
    const wide = all === undefined ? S.poolAll : all;
    S.convs.forEach(c => c.reports.forEach(r => {
      if (!r.run || r.run.oos || r.status === 'running') return;
      if (!wide && !inWindow(r)) return;
      (r.run.ids || []).concat(r.run.na || []).forEach(id => { if (!byId[id]) return; if (!m.has(id)) m.set(id, []); m.get(id).push({ c, r }); });
    }));
    return m;
  }
  /* 12/9 (main #82): 이번 주 신호 카드 품목(관심 급상승·곧 찾는 시기·거래 성장·관심 우위)도 바로 열린다.
   * 근거 보강 필요 목록과 '판단할 수 없는 품목'은 열지 않는다. 카드는 주 1회 계산이라 한 주 동안 같은 품목이 열린다. */
  const SIGNAL_OPEN = new Set(['surge', 'season', 'growth'].flatMap(id => sigById[id].items.map(i => i.id)));
  function openPool(all) {
    const m = reportPool(all);
    SIGNAL_OPEN.forEach(id => { if (!m.has(id)) m.set(id, []); });
    return m;
  }
  const poolSub = (pool, x) => { const n = (pool.get(x.id) || []).length; return [n ? `리포트 ${n}` : '', SIGNAL_OPEN.has(x.id) ? '이번 주 신호' : ''].filter(Boolean).join(' · '); };
  const lockedHtml = (title, what) => (reportPool(true).size ? `
    <div class="page-head"><div><h1 class="menu-title">${title === '후보 비교' ? '<img class="fx-ic" src="icons/balance_scale.png" alt="" width="30" height="30">' : '<img class="fx-ic" src="icons/telescope.png" alt="" width="30" height="30">'}${title}</h1></div></div>
    <div class="locked card">
      ${FAMascot.empty()}
      <h2>최근 ${POOL_DAYS}일 안에 만든 리포트가 없어요</h2>
      <p class="muted">새로 질문하거나, 이전 리포트에 나온 품목으로 ${what}.</p>
      <div class="locked-actions"><button type="button" class="btn" data-pool-all="1">이전 리포트 품목도 보기</button><a class="btn primary" href="#ai">AI 소싱에서 질문하기</a></div>
    </div>` : `
    <div class="page-head"><div><h1 class="menu-title">${title === '후보 비교' ? '<img class="fx-ic" src="icons/balance_scale.png" alt="" width="30" height="30">' : '<img class="fx-ic" src="icons/telescope.png" alt="" width="30" height="30">'}${title}</h1></div></div>
    <div class="locked card">
      ${FAMascot.empty()}
      <h2>리포트 초안이 생기면 쓸 수 있어요</h2>
      <p class="muted">AI 소싱에서 질문해 리포트 초안을 만들면, 그 리포트에 나온 품목으로 ${what}.</p>
      <a class="btn primary" href="#ai">AI 소싱에서 질문하기</a>
    </div>`);
  /* 고를 수 있는 품목 범위 (v0.7): 화면에 따로 줄을 두지 않고, 품목 선택 라벨 옆 ⓘ 안에 설명과 [이전 리포트 품목도 보기]를 둬요. */
  const poolInfo = () => infoBtn('pool', '고를 수 있는 품목 설명');
  const poolNote = pool => infoPop('pool', `${S.poolAll
    ? `모든 리포트와 이번 주 신호 카드에 나온 품목 ${pool.size}개를 보고 있어요. <button type="button" class="as-link" data-pool-all="0">최근 ${POOL_DAYS}일만 보기</button>`
    : `최근 ${POOL_DAYS}일 리포트(즐겨찾기 포함)와 이번 주 신호 카드에 나온 품목 ${pool.size}개만 고를 수 있어요. 다른 품목은 AI 소싱에서 질문하면 열려요.${openPool(true).size > pool.size ? ` <button type="button" class="as-link" data-pool-all="1">이전 리포트 품목도 보기</button>` : ''}`}`);

  /* BS02 월별 가격 지수 히트맵 (BUSINESS_ANALYTICS §4.8, main #63·#76): 상품 인텔리전스 1행, 후보 비교 선택 품목(최대 4행).
   * 프로토타입은 합성 가격을 24개월 평균 = 100으로 바꾼 예시 값이에요. 실제 지수는 같은 달 평년(2021–2025) = 100.
   * 빗금 = 가격 조사 없음: KAMIS 출하 월이 아닌 달(KAMIS 기준 시즌 품목)과 조사 가격이 없는 달. 수박처럼 KAMIS 연중 품목은 빗금이 없어요.
   * 색 단계는 반올림하기 전 값으로 정해요. 아래쪽 경계 포함(95 이상 105 미만 = 가운데). 경계값 확정: fe #21, DESIGN §8.4. */
  const HM_BINS = [70, 85, 115, 130]; // fe #55 A안
  /** 월별 가격 지수 (예시 값, 소수 첫째 자리) 또는 { na: 사유 }. 히트맵과 리포트 '최근 월 가격지수'가 같은 값을 써요. */
  function priceIndexAt(it, k) {
    const mon = +D.months[k].slice(5);
    const off = it.ship.type === 'season' && it.ship.basis === 'kamis' && !inShip(it.ship, mon);
    const v = it.price[k];
    if (off || v === null || v === undefined) return { na: off ? '출하 기간 아님' : '조사 가격 없음' };
    const vals = it.price.filter((x, j) => x !== null && x !== undefined && !(it.ship.type === 'season' && it.ship.basis === 'kamis' && !inShip(it.ship, +D.months[j].slice(5))));
    return { idx: Math.round(v / (vals.reduce((a, b) => a + b, 0) / vals.length) * 1000) / 10 }; // index_pct처럼 소수 첫째 자리
  }
  /** 리포트용 최근 월 가격지수: '102.4 (2026-10)' 또는 '-' (fe #21 이선진: 원/kg 대신, 값 없는 달은 '-'). */
  const latestIndexText = it => { const p = priceIndexAt(it, 23); return p.na ? `- <span class="small">(${esc(p.na)})</span>` : `${p.idx.toFixed(1)} <span class="small">(${D.months[23]})</span>`; };
  /** 리포트용 가격 변동성: 기간(24개월) + BS02 주의 문구 (fe #21). */
  const volText = it => `${it.volatility.toFixed(1)}% <span class="small">(24개월)</span>${it.bs02Caution ? ` <span class="small neg">주의: ${esc(it.bs02Caution)}</span>` : ''}`;
  function heatCell(it, k) {
    const mm = D.months[k];
    const p = priceIndexAt(it, k);
    if (p.na) return `<td class="hm hm-na" data-tip="<b>${esc(it.name)}</b> · ${mm}<br>${p.na}"><span class="sr-only">${mm} ${p.na}</span></td>`;
    const idx = p.idx;
    const bin = HM_BINS.filter(b => idx >= b).length + 1;
    return `<td class="hm hm-${bin}" data-tip="<b>${esc(it.name)}</b> · ${mm}<br>지수 ${idx.toFixed(1)} (100 = 평소 가격)"><span class="sr-only">${mm} 지수 ${idx.toFixed(1)}</span></td>`;
  }
  function heatmapHtml(items, opt = {}) {
    const head = D.months.map((mm, k) => `<th scope="col" class="hm-h">${k === 0 || mm.endsWith('-01') ? `<b>${mm.slice(2, 4)}.</b>` : ''}${+mm.slice(5)}</th>`).join('');
    return `<div class="card chart-card hm-card">${opt.noTitle ? '' : `<h3>월별 가격 지수 ${infoBtn('hm-' + items.map(i => i.id).join('-'), '월별 가격 지수 설명')}</h3>`}
      ${infoPop('hm-' + items.map(i => i.id).join('-'), "가격 조사가 없는 달(빗금)은 KAMIS 기준이에요. 브리핑 '제철' 배지는 도매시장 출하 물량 기준이라 둘이 다를 수 있어요(예: 수박). 색은 지수를 반올림하기 전 값으로 정해요.")}
      <p class="small">100 = 평소 가격 · ${D.months[0]} ~ ${D.months[23]} (24개월) · <span class="sim-label">예시 값</span> 실제 지수는 같은 달 평년(2021–2025 평균) = 100 (KAMIS 도매가)</p>
      <div class="hm-wrap"><table class="hm-table" aria-label="월별 가격 지수 히트맵"><thead><tr><th scope="col" class="hm-name"><span class="sr-only">품목</span></th>${head}</tr></thead>
        <tbody>${items.map(it => `<tr><th scope="row" class="hm-name">${esc(it.name)}</th>${D.months.map((_, k) => heatCell(it, k)).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="small hm-legend">같은 달 평년 가격과 비교: <i class="hm hm-1"></i>평년보다 30% 넘게 쌈 <i class="hm hm-2"></i>15–30% 쌈 <i class="hm hm-3"></i>평년과 비슷 (±15% 이내) <i class="hm hm-4"></i>15–30% 비쌈 <i class="hm hm-5"></i>평년보다 30% 이상 비쌈 · <i class="hm hm-na"></i>빗금 = 가격 조사 없음 (KAMIS)</p>
</div>`;
  }

  /* 계절성 달력 (DESIGN §8.5, fe #19): 관심 시작 = 예년 상승 시작 주(MK02), 출하 = 출하 월(BS02),
   * 가격 = 월별 가격 지수의 최근 12개월(히트맵과 같은 값·색). 새로 계산하는 값은 없어요.
   * ISO 주 → 'n월 n째 주'는 표시용 변환: 그 주의 목요일이 든 달·몇째 주 (ISO 기준, CHART_INTERFACE C5와 같음, 2026년 달력). */
  const ORD = ['첫째', '둘째', '셋째', '넷째', '다섯째'];
  function onsetMonthWeek(week) {
    const jan4 = new Date(2026, 0, 4);
    const thu = new Date(2026, 0, 4 - ((jan4.getDay() + 6) % 7) + (week - 1) * 7 + 3);
    return { month: thu.getMonth() + 1, label: `${thu.getMonth() + 1}월 ${ORD[Math.ceil(thu.getDate() / 7) - 1]} 주` };
  }
  const onsetTile = it => (it.onset ? onsetMonthWeek(it.onset.week).label : '일정하지 않음');
  function seasonCalendarHtml(it) {
    const om = it.onset ? onsetMonthWeek(it.onset.week) : null;
    const months = Array.from({ length: 12 }, (_, k) => k + 1);
    const wk = om ? om.label.split(' ')[1] : ''; // '셋째'
    const interestCells = months.map(m => (om && om.month === m
      ? `<td class="sc-cell sc-onset" data-tip="<b>${esc(it.name)}</b> · 예년 관심이 오르기 시작하는 주<br>${esc(om.label)} (ISO ${it.onset.week}주, ${esc(it.onset.basis)} 기준)">${wk} 주<span class="sr-only"> 관심이 오르기 시작</span></td>`
      : '<td class="sc-cell"></td>')).join('');
    const shipCells = it.ship.type === 'na' ? `<td class="sc-text" colspan="12">- (${esc(it.ship.reason)})</td>`
      : months.map(m => (shipsIn(it, m) ? `<td class="sc-cell sc-ship" data-tip="<b>${esc(it.name)}</b> · ${m}월 출하"><span class="sr-only">출하</span></td>` : '<td class="sc-cell"></td>')).join('');
    // 가격: 히트맵 24개월 중 최근 12개월을 같은 달 칸에 (평균 내지 않음, 연도는 툴팁에)
    const priceCells = months.map(m => {
      const k = D.months.findIndex((mm, j) => j >= 12 && +mm.slice(5) === m);
      const p = priceIndexAt(it, k), mm = D.months[k];
      if (p.na) return `<td class="hm hm-na" data-tip="<b>${esc(it.name)}</b> · ${mm}<br>${p.na}"><span class="sr-only">${mm} ${p.na}</span></td>`;
      const bin = HM_BINS.filter(b => p.idx >= b).length + 1;
      return `<td class="hm hm-${bin}" data-tip="<b>${esc(it.name)}</b> · ${mm}<br>지수 ${p.idx.toFixed(1)} (100 = 평소 가격)"><span class="sr-only">${mm} 지수 ${p.idx.toFixed(1)}</span></td>`;
    }).join('');
    return `<div class="card season-cal"><h3>계절성 달력 ${infoBtn('cal-' + it.id, '계절성 달력 설명')}</h3>
      ${infoPop('cal-' + it.id, '1년 중 <b>사람들이 찾기 시작하는 때</b>(관심), <b>도매시장에 나오는 때</b>(출하), <b>그때 값</b>(가격)을 같은 달 칸에서 봐요. 셋은 따로 정한 값이라 겹치지 않을 수 있어요.')}
      <div class="hm-wrap"><table class="sc-table" aria-label="계절성 달력"><thead><tr><th scope="col" class="sc-name"><span class="sr-only">구분</span></th>${months.map(m => `<th scope="col" class="hm-h">${m}월</th>`).join('')}</tr></thead>
        <tbody>
          <tr><th scope="row" class="sc-name">관심 시작</th>${om ? interestCells : `<td class="sc-text" colspan="12">해마다 시작하는 때가 달라요 (예년 시작 주 없음)</td>`}</tr>
          <tr><th scope="row" class="sc-name">출하</th>${shipCells}</tr>
          <tr><th scope="row" class="sc-name">가격 <span class="small">최근 12개월</span></th>${priceCells}</tr>
        </tbody></table></div>
      <p class="small sc-legend"><i class="sc-sw sc-onset"></i>예년에 관심이 오르기 시작하는 주 <i class="sc-sw sc-ship"></i>출하되는 달 · 가격: <i class="hm hm-1"></i><i class="hm hm-2"></i>평소보다 쌈 <i class="hm hm-3"></i>비슷 <i class="hm hm-4"></i><i class="hm hm-5"></i>비쌈 <i class="hm hm-na"></i>조사 없음</p>
      <ul class="sc-notes">
        <li><b>관심 시작</b> · ${om ? `예년엔 <b>${esc(om.label)}</b>부터 찾는 사람이 늘기 시작해요 (ISO ${it.onset.week}주 · ${esc(it.onset.basis)} 기준). 이번 주 브리핑 '다가오는 시즌'과 같은 값이에요.` : '해마다 관심이 오르기 시작하는 때가 달라 표시하지 않아요.'}</li>
        <li><b>출하</b> · ${esc(shipLine(it))}${shipSrc(it) ? ` <span class="small">(${esc(shipSrc(it))})</span>` : ''}</li>
        <li><b>가격</b> · 최근 12개월(${D.months[12]} ~ ${D.months[23]}) 월별 가격 지수예요 (100 = 같은 달 평년). 24개월 전체는 <a href="#" data-jump="sec-biz">비즈니스 분석의 월별 가격 지수</a>에서 봐요.</li>
      </ul>
      <p class="small">관심: 네이버 데이터랩 파생(예년 시작 주) · 출하: ${esc(shipSrc(it) || '출하 시즌 (BS02)')} · 가격: KAMIS 도매가 지수 · <span class="sim-label">예시 값</span></p></div>`;
  }

  function screenIntel(id) {
    const pool = openPool();
    if (!pool.size) { main().innerHTML = lockedHtml('상품 인텔리전스', '상세 분석을 볼 수 있어요'); return; }
    const POOL = ITEMS.filter(x => pool.has(x.id));
    const top = [...POOL].sort((a, b) => (composite(b) ?? -1) - (composite(a) ?? -1))[0];
    const asked = byId[id];
    const outside = asked && !pool.has(asked.id);
    const it = asked && !outside ? asked : top;
    const isNA = it.grade === 'N/A';
    const hist = reportsWith(it);
    const total = S.convs.reduce((n, c) => n + c.reports.length, 0);
    const notes = aiNotes(it);
    const gaps = evidenceGaps(it);
    const li = arr => arr.map(x => `<li>${esc(x)}</li>`).join('');
    const per = D.months[0] + ' ~ ' + D.months[23] + ' (24개월)';
    const tile = (label, value, unit, foot) => `<div class="stat"><div class="label">${label}</div><div class="value">${value}${unit && value !== NA ? `<small>${unit}</small>` : ''}</div><div class="foot">${foot}</div></div>`;
    const rank = isNA ? null : [...GRADED].sort((a, b) => composite(b) - composite(a)).indexOf(it) + 1;
    const [rg, ri, rs] = ival(it);
    const summary = isNA ? `관심은 관찰되지만 ${it.naReason.split(' — ')[0]}이라 등급을 내지 않은 품목이에요.`
      : `거래 성장 ${pctText(it.marketGrowth)}, 관심이 다른 품목보다 ${pctText(it.relInterest)}인 ${it.group}예요.`;
    const docs = it.docs.length;
    main().innerHTML = `
      <div class="page-head"><div><h1 class="menu-title"><img class="fx-ic" src="icons/telescope.png" alt="" width="30" height="30">상품 인텔리전스</h1><div class="sub">품목 하나의 거래·관심·가격·등급 근거를 한 화면에서 봐요.</div></div><span class="small">데이터 기준월 ${D.meta.dataAsOf}</span></div>
      <div class="filters intel-bar">
        <div class="intel-pick"><span>품목 선택 ${poolInfo()}</span>${catPickerHtml({ pid: 'intel', btnHtml: `<span class="picker-name">${esc(it.name)}</span>${gradeBadge(it.grade)}`, aria: '볼 품목 고르기', opts: POOL, pool, current: it.id })}</div>
        <span class="intel-bar-right"><a class="btn sm" href="#review-${it.id}">도입 검토</a><button type="button" class="btn sm primary" data-ask="${esc(it.name)}의 거래와 관심 근거를 보여 줘">이 품목으로 질문하기</button></span>
      </div>
      ${poolNote(pool)}
      ${outside ? `<div class="notice warn" style="margin-bottom:12px">${esc(asked.name)}${josa(asked.name, '은', '는')} 아직 리포트나 이번 주 신호 카드에 없어 볼 수 없어요. AI 소싱에서 ${esc(asked.name)}${josa(asked.name, '이', '가')} 들어간 질문을 하면 볼 수 있어요.</div>` : ''}
      <section class="card intel-summary">
        <div class="intel-head">
          <div>
            <h1>${esc(it.name)}</h1>
            <div class="intel-kw"><span class="small">떠오르는 관련 키워드</span>${it.keywords.map(k => `<span class="tag">${esc(k)}</span>`).join('')}<span class="demo-tag">예시</span></div>
            <p class="muted" style="margin:0">${esc(summary)}</p>
            <div class="meta">
              <span>평가 기간 <b>${per}</b></span>
              <span>데이터 커버리지 <b>${it.coverage}%</b></span>
              <span>근거 상태 <b>${evidenceState(it)}</b></span>
              <span>데이터 기준월 <b>${D.meta.dataAsOf}</b></span>
              <span title="${esc(shipSrc(it) || '출하 시즌 (BUSINESS_ANALYTICS §4.10)')}">출하 시기 <b>${esc(shipLine(it))}</b>${shipBadge(it)}</span>
            </div>
          </div>
        </div>
        <p class="caution-line"><span class="badge-caution">주의</span> 등급은 평가 품목 ${ITEMS.length}개 중 등급을 낸 ${GRADED.length}개 안에서의 상대 우선순위예요. 시장 가격은 매입 원가·마진이 아니고, 관심 지수는 판매량이 아니에요.${isNA ? ' <b>이 품목은 필요한 값이 부족해 등급을 내지 않았어요.</b>' : ''}</p>
      </section>
      <section class="section intel-sec" id="sec-grade">
        <div class="section-title"><h2><img class="fx-ic" src="icons/gem_stone.png" alt="" width="30" height="30">소싱 등급</h2><span class="small">예시 값 · 산식·가중치·임계값 미확정 (SG01 초안, PTS §8)</span></div>
        <div class="card">
          ${isNA ? `<p><b>등급을 내지 않은 이유</b> — 필요한 값이 없거나 부족하면 임의로 채우지 않고 N/A로 둬요.</p>
            <div class="table-wrap"><table><thead><tr><th>필수 입력</th><th>상태</th><th>상세</th></tr></thead><tbody>
              <tr><td>거래 성장</td><td><b>값 없음</b></td><td>${esc(it.naReason)}</td></tr></tbody></table></div>
            <h3 style="margin-top:14px">등급을 내려면 필요한 근거</h3><ul class="limitations">${li(it.needs.concat(['같은 기간 도매 거래량 데이터']))}</ul>`
          : `<div class="filters" style="gap:16px;margin-bottom:12px">${gradeBadge(it.grade, true)}
              <div><b>${GRADE_MEANING[it.grade]}</b><div class="small">예시 백분위 평균 ${composite(it)} · 등급을 낸 품목 ${GRADED.length}개 중 ${rank}위 (상대 순위)</div></div></div>
            <p class="small grade-cohort">백분위 = 등급을 받은 품목 ${GRADED.length}개 안의 위치예요 (SG01 코호트, 예시 값). 100에 가까울수록 우선순위가 높은 쪽이에요.</p>
            <div class="table-wrap"><table><thead><tr><th>평가 지표</th><th class="num">근거 값</th><th>방향</th><th class="num">백분위 (예시)</th><th>출처</th><th>관찰 기간</th><th>등급 반영</th></tr></thead><tbody>
              <tr><td>거래 성장</td><td class="num">${pctText(it.marketGrowth)}</td><td class="small nowrap">높을수록 우선</td><td class="num">${scoreOf(rg)}</td><td>${srcTag('trade')}</td><td class="small">${esc(D.meta.marketPeriod)}</td><td>반영</td></tr>
              <tr><td>지속 관심 (3개월)</td><td class="num">${pctText(it.relInterest)}</td><td class="small nowrap">높을수록 우선</td><td class="num">${scoreOf(ri)}</td><td>${srcTag('interest')}</td><td class="small">${esc(D.meta.interestPeriod)} (작년 같은 기간 대비)</td><td>반영</td></tr>
              <tr><td>가격 안정성</td><td class="num">CV ${it.volatility.toFixed(1)}%</td><td class="small nowrap">낮을수록 우선</td><td class="num">${scoreOf(rs)}</td><td>${srcTag('price')}</td><td class="small">${per}${it.priceGap ? ' (결측 제외)' : ''}</td><td>반영</td></tr>
              <tr><td>데이터 커버리지</td><td class="num">${it.coverage}%</td><td class="small">—</td><td class="num">—</td><td>—</td><td class="small">${per}</td><td>적격성 조건</td></tr>
            </tbody></table></div>`}
          <h3 style="margin-top:14px">누락·제한된 근거</h3>
          <ul class="limitations">${gaps.length ? li(gaps) : '<li>필수 입력 누락 없음</li>'}</ul>
          <h3 style="margin-top:10px">해석 한계</h3>
          <ul class="limitations">
            <li>백분위는 등급을 받은 품목 ${GRADED.length}개 안의 위치를 0–100으로 바꾼 예시 값이에요. 품목 구성이 바뀌면 백분위와 등급도 바뀔 수 있어요. 가격 안정성은 변동성(CV)이 낮을수록 백분위가 높아요.</li>
            <li>등급은 조사·검토 우선순위이며 판매 가능성, 수익성, 상품 성공, 매입 수량을 뜻하지 않아요.</li>
            <li>계산이 정확하다고 사업적 타당성이 증명되지는 않아요 (PTS §8).</li>
          </ul>
        </div>
      </section>
      <section class="section intel-sec" id="sec-ai">
        <div class="section-title"><h2><img class="fx-ic" src="icons/light_bulb.png" alt="" width="30" height="30">AI 해석</h2><span class="sim-label">시뮬레이션 — 위 지표만으로 만든 템플릿 문장</span></div>
        <div class="ai-board">
          <div><h3>핵심 발견</h3><ul class="limitations">${li(notes.find)}</ul></div>
          <div><h3>검토해 볼 이유</h3><ul class="limitations">${li(notes.why)}</ul></div>
          <div><h3>잠재 우려</h3><ul class="limitations">${li(notes.concern)}</ul></div>
          <div><h3>추가로 필요한 정보</h3><ul class="limitations">${li(it.needs)}</ul></div>
          <div class="ai-wide"><h3>다음 조사 단계 제안</h3><ul class="limitations">
            <li>같은 ${it.group} 품목과 <a href="#compare">후보 비교</a>에서 비교해 상대 위치를 확인해요.</li>
            <li>근거 문서 원문과 규격·표시 기준을 확인해요.</li>
            <li>공급 조건·매입 원가 확인과 최종 도입 결정은 MD가 직접 해요. 이 해석은 구매 권고가 아니에요.</li>
          </ul></div>
        </div>
      </section>
      <nav class="subnav" aria-label="섹션 이동">
        <a href="#" data-jump="sec-biz">비즈니스 분석</a><a href="#" data-jump="sec-mkt">마케팅 분석</a><a href="#" data-jump="sec-doc">근거 문서</a><a href="#" data-jump="sec-hist">리서치 이력·근거</a>
      </nav>

      <section class="section intel-sec" id="sec-biz">
        <div class="section-title"><h2><img class="fx-ic" src="icons/bar_chart.png" alt="" width="30" height="30">비즈니스 분석</h2></div>
        <div class="grid g3">
          ${tile('최근 12개월 거래량', num0(it.volumeLast12), '톤', '2025-11 ~ 2026-10')}
          ${tile('거래 성장률', pct(it.marketGrowth), '', '직전 12개월 대비')}
          ${tile('가격 변동성', it.volatility.toFixed(1) + '%', '', '24개월 변동계수(CV)')}
        </div>
        <div class="grid g2" style="margin-top:16px">
          <div class="card chart-card"><h3>월별 도매 거래량</h3><p class="small">톤/월 · 데이터 범위 ${it.marketGrowth === null ? '없음' : per}</p><div id="ch-mkt"></div></div>
          <div class="card chart-card"><h3>시장 가격 추이</h3><p class="small">원/kg · 데이터 범위 ${per}${it.priceGap ? ' · 빈 구간은 결측' : ''}</p><div id="ch-price"></div></div>
        </div>
        <div style="margin-top:16px">${heatmapHtml([it])}</div>
      </section>

      <section class="section intel-sec" id="sec-mkt">
        <div class="section-title"><h2><img class="fx-ic" src="icons/megaphone.png" alt="" width="30" height="30">마케팅 분석</h2></div>
        <div class="grid g2">
          ${tile('지속 관심 (3개월)', pct(it.relInterest), '', `작년 이맘때보다 · 다른 품목 대비 (원래 값 ${pctText(it.yoyInterest)}, 중앙값 ${pctText(D.meta.interestMedianYoY)})`)}
          ${tile('급상승 관심 (2주)', it.surge ? surgeText(it) : '급상승 아님', '', `직전 12주보다 · 다른 품목 대비 · ${esc(D.meta.surgeRefWeeks)}`)}
        </div>
        ${it.surge ? `<div class="notice warn" style="margin-top:12px"><b>급상승 관심 (2주)</b> · 다른 품목보다 갑자기 늘었어요(${surgeText(it)}, ${esc(D.meta.surgeRefWeeks)}). 위 지표는 3개월 평균이라 최근 몇 주의 급상승이 덜 반영됐어요.</div>` : ''}
        <div style="margin-top:16px">${seasonCalendarHtml(it)}</div>
      </section>




      <section class="section intel-sec" id="sec-doc">
        <div class="section-title"><h2><img class="fx-ic" src="icons/page_facing_up.png" alt="" width="30" height="30">근거 문서</h2><span class="small">가상 문서 — 실제 문서가 아님</span></div>
        <div class="grid g2">${it.docs.map(d => `<div class="card"><span class="tag doc">${esc(d.type)}</span><h3 style="margin-top:6px">${esc(d.title)}</h3><p class="small">${esc(d.publisher)} · ${d.date}</p><p>${esc(d.snippet)}</p></div>`).join('')}</div>
      </section>

      <section class="section intel-sec" id="sec-hist">
        <div class="section-title"><h2><img class="fx-ic" src="icons/flashlight.png" alt="" width="30" height="30">리서치 이력·근거</h2><span class="small">기록의 리포트 ${total}개 기준</span></div>
        <div class="grid g4">
          ${tile('리포트 등장', hist.length, '건', `전체 ${total}건 중`)}
          ${tile('최고 순서', hist.length ? Math.min(...hist.map(h => h.rank)) : '—', hist.length ? '번째' : '', hist.length ? `1번째 ${hist.filter(h => h.rank === 1).length}회` : '아직 리포트에 없음')}
          ${tile('연결된 근거', (it.marketGrowth === null ? 2 : 3) + docs, '개', `데이터 출처 ${it.marketGrowth === null ? 2 : 3} · 문서 ${docs}`)}
          ${tile('근거 보강 필요', gaps.length, '건', gaps.length ? '아래 목록 참고' : '누락 없음')}
        </div>
        <div class="grid g2" style="margin-top:16px">
          <div class="card"><h3>리서치 이력</h3>
            ${hist.length ? `<div class="table-wrap"><table><thead><tr><th>생성일</th><th>질문</th><th class="num">순서</th></tr></thead><tbody>
              ${hist.map(h => `<tr><td class="small">${esc(h.r.createdAt)}</td><td><a href="#report-${h.c.id}-${h.r.id}">${esc(h.r.question)}</a><div class="small">${esc(fullName(h.c, h.r))}</div></td><td class="num">${h.rank}번째</td></tr>`).join('')}
            </tbody></table></div>` : '<p class="empty">이 품목이 들어간 리포트가 아직 없어요. AI 소싱에서 질문해 보세요.</p>'}
            <p class="small" style="margin-top:8px">순서는 각 리포트의 정렬 기준에 따른 위치이며 소싱 등급과 달라요.</p></div>
          <div class="card"><h3>근거 보강 필요</h3>
            ${gaps.length ? `<ul class="limitations">${li(gaps)}</ul>` : '<p class="small">필수 입력과 시장 리포트 근거가 모두 연결되어 있어요.</p>'}
            <h3 style="margin-top:12px">추가 확인 항목</h3><ul class="limitations">${li(it.needs)}</ul></div>
        </div>
        <div class="card" style="margin-top:16px"><h3>근거 연결 (Evidence Trace)</h3>
          <p class="small">화면과 리포트에 쓰인 수치·문서가 어느 출처와 기간에서 왔는지 보여 줘요.</p>
          <div class="table-wrap"><table><thead><tr><th>근거 항목</th><th class="num">값</th><th>출처</th><th>관찰 기간</th><th>출처 상태</th><th class="num">인용 리포트</th></tr></thead><tbody>
            ${[['거래 성장률', pctText(it.marketGrowth), it.marketGrowth === null ? null : 'trade', it.marketGrowth === null ? '없음' : D.meta.marketPeriod],
               ['소비자 관심 증가율', pctText(it.relInterest), 'interest', D.meta.interestPeriod],
               ['관심 직전 3개월 대비 (참고: 시즌 영향이 섞여 판단에 쓰지 않음)', pctText(it.momentum), 'interest', '최근 3개월 vs 직전 3개월'],
               ['가격 변동성', it.volatility.toFixed(1) + '%', 'price', per]]
              .map(([l, v, s, p]) => `<tr><td>${l}</td><td class="num">${v === '값 없음' ? NA : esc(v)}</td><td>${srcTag(s)}</td><td class="small">${esc(p)}</td><td>${s ? esc(SRC[s].status) : '—'}</td><td class="num">${s && v !== '값 없음' ? hist.length + '건' : '—'}</td></tr>`).join('')}
            ${it.docs.map(d => `<tr><td>문서 · ${esc(d.type)}</td><td class="num">—</td><td><span class="tag doc">${esc(d.title)}</span></td><td class="small">${d.date}</td><td>가상 문서</td><td class="num">${hist.length}건</td></tr>`).join('')}
          </tbody></table></div>
        </div>
      </section>`;

    initCmpPicker(document.getElementById('intel-picker'), pid => { if (pid !== it.id) location.hash = '#intel-' + pid; });
    main().querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); document.getElementById(a.dataset.jump).scrollIntoView({ behavior: 'smooth' }); }));
    bindAsk();
    const C = window.FACharts, el = x => document.getElementById(x);
    if (it.marketGrowth === null) el('ch-mkt').innerHTML = '<p class="empty">이 기간 거래량 데이터가 없어요.</p>';
    else C.lineChart(el('ch-mkt'), { labels: D.months, series: [{ name: '거래량', values: it.market, color: PAL[0] }], unit: '톤' });
    C.lineChart(el('ch-price'), { labels: D.months, series: [{ name: '시장 가격', values: it.price, color: PAL[0] }], unit: '원/kg' });
    decorateBlocks({ screen: 'intel', items: [it], title: `상품 인텔리전스 · ${it.name}`, key: `intel:${it.id}` });
  }

  /* 후보 비교 — 이전 프로토타입 화면 구성(선택 칩 + 후보 추가 목록, 비교표, 리서치 이력 비교, 그래프 3개 — 관심 추이 선은 1차 제외, fe #19)을 v2 품목 데이터로. */
  const PAL_SOFT = window.FACharts.PALETTE_SOFT;
  /** Custom listbox (a native <select> list can't be styled). Enter/Space/↓ opens; ↑↓ Home End move; Enter picks; Esc/Tab closes. */
  function initPicker(root, onPick) {
    if (!root) return;
    const btn = root.querySelector('.picker-btn'), list = root.querySelector('.picker-list');
    const items = [...list.querySelectorAll('[role="option"]')];
    let active = -1;
    const setActive = k => {
      items.forEach((li, j) => li.classList.toggle('active', j === k));
      active = k;
      if (k >= 0) { list.setAttribute('aria-activedescendant', items[k].id); items[k].scrollIntoView({ block: 'nearest' }); }
    };
    const outside = e => { if (!root.contains(e.target)) close(false); };
    const open = () => { list.hidden = false; btn.setAttribute('aria-expanded', 'true'); setActive(0); list.focus(); document.addEventListener('pointerdown', outside); };
    const close = refocus => { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside); if (refocus) btn.focus(); };
    btn.addEventListener('click', () => (list.hidden ? open() : close(true)));
    btn.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); open(); } });
    list.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.min(active + 1, items.length - 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(active - 1, 0)); }
      else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
      else if (e.key === 'End') { e.preventDefault(); setActive(items.length - 1); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (active >= 0) { close(false); onPick(items[active].dataset.id); } }
      else if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'Tab') close(false);
    });
    items.forEach((li, k) => {
      li.addEventListener('pointermove', () => setActive(k));
      li.addEventListener('click', () => { close(false); onPick(li.dataset.id); });
    });
  }

  /** 카테고리 → 품목(검색) 2단계 선택. 후보 비교의 [+ 후보 추가]와 상품 인텔리전스의 품목 선택이 같이 쓴다. */
  function catPickerHtml({ pid, btn, btnHtml, aria, opts, pool, fixed, current, sub, catSub }) {
    return `<div class="picker cat-picker" id="${pid}-picker">
      <button type="button" class="picker-btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="${pid}-panel">${btnHtml || esc(btn)}</button>
      <div class="picker-list cmp-panel" id="${pid}-panel" role="dialog" aria-label="${esc(aria)}" hidden>
        <div class="cmp-step" data-step="cat" ${fixed ? 'hidden' : ''}>
          <p class="cmp-step-h">카테고리 고르기</p>
          ${['과일', '채소'].map(g => { const n = opts.filter(x => x.group === g).length; return `<button type="button" class="cmp-opt" data-cat="${g}" ${n ? '' : 'disabled'}><span class="picker-name">${g}</span><span class="picker-cat">${n ? `품목 ${n}` : (catSub || '리포트에 없음')}</span><span class="cmp-chev" aria-hidden="true">›</span></button>`; }).join('')}
        </div>
        <div class="cmp-step" data-step="item" ${fixed ? '' : 'hidden'}>
          <div class="cmp-step-top">${fixed ? `<span class="cmp-step-h"><b>${esc(fixed)}</b> 안에서 고르기</span>` : '<button type="button" class="cmp-back">‹ 카테고리</button><b class="cmp-cur"></b>'}</div>
          <label class="fav-search cmp-search"><span class="sr-only">품목 검색</span><svg class="fav-search-ic" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input class="input" type="search" autocomplete="off"></label>
          <div class="cmp-opts">${opts.map(x => `<button type="button" class="cmp-opt ${x.id === current ? 'current' : ''}" data-id="${x.id}" data-group="${x.group}" ${x.id === current ? 'aria-current="true"' : ''}><span class="picker-name">${esc(x.name)}</span><span class="picker-cat">${x.id === current ? '보는 중' : sub ? sub(x) : poolSub(pool, x)}</span>${gradeBadge(x.grade)}</button>`).join('')}</div>
          <p class="small cmp-none" hidden>찾는 품목이 없어요.</p>
        </div>
      </div>
    </div>`;
  }
  /** 후보 추가: ① 카테고리(과일·채소) → ② 그 안의 품목. 분류 제한 없음(12/8). */
  function initCmpPicker(root, onPick) {
    if (!root) return;
    const btn = root.querySelector('.picker-btn'), panel = root.querySelector('.cmp-panel');
    const catStep = panel.querySelector('[data-step="cat"]'), itemStep = panel.querySelector('[data-step="item"]');
    const visibleOpts = () => [...panel.querySelectorAll('.cmp-step:not([hidden]) .cmp-back, .cmp-step:not([hidden]) input[type="search"], .cmp-step:not([hidden]) .cmp-opt:not([hidden]):not([disabled])')];
    const focusFirst = () => { const o = visibleOpts().find(b => b.classList.contains('cmp-opt')) || visibleOpts()[0]; o && o.focus(); };
    const showCat = () => { if (!catStep) return; catStep.hidden = false; itemStep.hidden = true; focusFirst(); };
    const q = panel.querySelector('input[type="search"]'), none = panel.querySelector('.cmp-none');
    let curGroup = null;
    const filter = () => {
      const t = (q.value || '').trim();
      let n = 0;
      itemStep.querySelectorAll('[data-group]').forEach(b => { const ok = (!curGroup || b.dataset.group === curGroup) && (!t || b.textContent.includes(t)); b.hidden = !ok; if (ok) n++; });
      none.hidden = n > 0;
    };
    const showItems = g => {
      if (g) { curGroup = g; const cur = itemStep.querySelector('.cmp-cur'); if (cur) cur.textContent = g; }
      q.value = ''; filter();
      if (catStep) catStep.hidden = true;
      itemStep.hidden = false; q.focus();
    };
    q.addEventListener('input', filter);
    q.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); const o = itemStep.querySelector('.cmp-opt:not([hidden])'); o && o.focus(); }
      else if (e.key === 'Enter') { e.preventDefault(); const vis = [...itemStep.querySelectorAll('.cmp-opt:not([hidden])')]; if (vis.length === 1) { close(false); onPick(vis[0].dataset.id); } }
      else if (e.key === 'Backspace' && !q.value) { e.stopPropagation(); if (itemStep.querySelector('.cmp-back')) { e.preventDefault(); showCat(); } }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') e.stopPropagation();
    });
    const outside = e => { if (!root.contains(e.target)) close(false); };
    const open = () => { panel.hidden = false; btn.setAttribute('aria-expanded', 'true'); if (catStep.hidden) showItems(null); else showCat(); document.addEventListener('pointerdown', outside); };
    const close = refocus => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside); if (refocus) btn.focus(); };
    btn.addEventListener('click', () => (panel.hidden ? open() : close(true)));
    btn.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); open(); } });
    panel.addEventListener('click', e => {
      const c = e.target.closest('[data-cat]'), it = e.target.closest('[data-id]'), back = e.target.closest('.cmp-back');
      if (c && !c.disabled) showItems(c.dataset.cat);
      else if (back) showCat();
      else if (it) { close(false); onPick(it.dataset.id); }
    });
    panel.addEventListener('keydown', e => {
      const list = visibleOpts(), k = list.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); (list[k + 1] || list[0]).focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); (list[k - 1] || list[list.length - 1]).focus(); }
      else if (e.key === 'ArrowLeft' || e.key === 'Backspace') { if (itemStep.querySelector('.cmp-back') && !itemStep.hidden) { e.preventDefault(); showCat(); } }
      else if (e.key === 'Escape') { e.preventDefault(); close(true); }
    });
  }

  function screenCompare() {
    const pool = openPool();
    if (!pool.size) { main().innerHTML = lockedHtml('후보 비교', '2~4개를 나란히 비교할 수 있어요'); return; }
    S.compare = S.compare.filter(id => byId[id] && pool.has(id));
    const ids = S.compare.slice();
    const opts = ITEMS.filter(x => pool.has(x.id) && !ids.includes(x.id));
    const per = D.months[0] + ' ~ ' + D.months[23];
    const colStyle = k => `style="--c:${PAL[k]};--c-soft:${PAL_SOFT[k]}"`;
    main().innerHTML = `
      <div class="page-head"><div><h1 class="menu-title"><img class="fx-ic" src="icons/balance_scale.png" alt="" width="30" height="30">후보 비교</h1><div class="sub">2–4개 품목을 같은 관찰 기간(${per})과 단위로 비교해요.</div></div><span class="small">데이터 기준월 ${D.meta.dataAsOf}</span></div>
      <div class="cmp-pickbar">
        <div class="filters">
          ${ids.map((id, k) => `<span class="chip cmp-chip" ${colStyle(k)}><i class="cmp-dot" style="background:${PAL[k]}"></i>${esc(byId[id].name)}<button type="button" class="cmp-x" data-rm="${id}" aria-label="${esc(byId[id].name)} 빼기">×</button></span>`).join('')}
          ${ids.length < 4 && opts.length ? catPickerHtml({ pid: 'cmp', btn: '+ 후보 추가', aria: '비교할 품목 고르기', opts, pool }) : `<span class="small">${ids.length >= 4 ? '최대 4개' : '고를 수 있는 품목을 다 넣었어요'}</span>`}
          ${poolInfo()}
          ${ids.length ? '<button type="button" class="btn sm cmp-reset" id="cmp-reset">모두 빼기</button>' : ''}
        </div>
        ${poolNote(pool)}
      </div>
      <div id="cmp-body" class="section"></div>`;
    main().querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => { S.compare = ids.filter(x => x !== b.dataset.rm); save(); render(); }));
    const rs = document.getElementById('cmp-reset');
    rs && rs.addEventListener('click', () => { S.compare = []; save(); render(); });
    initCmpPicker(document.getElementById('cmp-picker'), id => { if (!S.compare.includes(id) && S.compare.length < 4) S.compare.push(id); save(); render(); });
    const body = document.getElementById('cmp-body');
    if (ids.length < 2) {
      body.innerHTML = pool.size < 2
        ? `<div class="notice info">고를 수 있는 품목이 ${pool.size}개라 비교할 수 없어요. AI 소싱에서 품목이 더 들어간 질문을 해 보세요.</div>`
        : `<div class="notice info">비교할 품목을 2개 이상 고르세요. 위 [+ 후보 추가]로 넣을 수 있어요.</div>`;
      return;
    }
    const cs = ids.map(id => byId[id]);
    const warn = [];
    cs.forEach(c => {
      if (c.grade === 'N/A') warn.push(`${c.name}: ${c.naReason} — 거래량·거래 성장률은 "값 없음"으로 표시하고 비교에서 빼요.`);
      if (c.priceGap) warn.push(`${c.name}: ${c.priceGap} — 변동성은 나머지 달로 계산한 값이에요.`);
    });
    const row = (label, f, cls = 'num') => `<tr><th scope="row">${label}</th>${cs.map((c, k) => `<td class="${cls} cmp-col" ${colStyle(k)}>${f(c)}</td>`).join('')}</tr>`;
    const srcN = c => (c.marketGrowth === null ? 2 : 3);
    body.innerHTML = `
      ${warn.length ? `<div class="caution-list">${warn.map(w => `<p class="caution-line"><span class="badge-caution">주의</span> ${esc(w)}</p>`).join('')}<p class="small">빈 값은 0으로 채우지 않아요.</p></div>` : '<p class="small cmp-ok">고른 품목 모두 같은 관찰 기간·단위의 데이터를 갖추고 있어요.</p>'}
      <section class="section intel-sec cmp-sec"><div class="section-title"><h2><img class="fx-ic" src="icons/bar_chart.png" alt="" width="30" height="30">지표 비교</h2></div>
      <div class="table-wrap"><table class="cmp-table">
        <thead><tr><th class="cmp-label">지표</th>${cs.map((c, k) => `<th class="cmp-col" ${colStyle(k)}><a href="#intel-${c.id}">${esc(c.name)}</a></th>`).join('')}</tr></thead>
        <tbody>
          ${row('소싱 등급', c => gradeBadge(c.grade), '')}
          ${row('거래 성장률 (12개월)', c => pct(c.marketGrowth))}
          ${row('최근 12개월 거래량', c => (c.volumeLast12 === null ? NA : num0(c.volumeLast12) + '톤'))}
          ${row('지속 관심 (3개월)', c => pct(c.relInterest))}
          ${row('급상승 관심 (2주)', c => (c.surge ? `<b>${surgeText(c)}</b>` : '<span class="na-text">급상승 아님</span>'))}
          ${row('가격 변동성 (CV)', c => c.volatility.toFixed(1) + '%')}
          ${row('출하 시기', c => esc(shipLine(c)), '')}
          ${row('근거 상태', c => { const g = evidenceGaps(c); return `${evidenceState(c)} · 커버리지 ${c.coverage}% · 출처 ${srcN(c)} · 문서 ${c.docs.length}${g.length ? `<br><span class="small">보강 필요: ${g.map(esc).join(' · ')}</span>` : ''}`; }, '')}
        </tbody></table></div></section>
      <section class="section intel-sec cmp-sec"><div class="section-title"><h2><img class="fx-ic" src="icons/chart_increasing.png" alt="" width="30" height="30">지표 그래프</h2></div>
      <div class="grid g3">
        <div class="card chart-card"><h3>거래 성장률</h3><p class="small">% · 최근 12개월 vs 직전 12개월</p><div id="cc-growth"></div></div>
        <div class="card chart-card"><h3>지속 관심 (3개월)</h3><p class="small">% · 작년 이맘때보다 · 다른 품목 대비 (16개 품목 중앙값 기준)</p><div id="cc-ig"></div></div>
        <div class="card chart-card"><h3>가격 변동성</h3><p class="small">% (CV) · 낮을수록 안정</p><div id="cc-vol"></div></div>
      </div></section>
      <section class="section intel-sec cmp-sec"><div class="section-title"><h2><img class="fx-ic" src="icons/spiral_calendar.png" alt="" width="30" height="30">월별 가격 지수 ${infoBtn('hm-' + cs.map(i => i.id).join('-'), '월별 가격 지수 설명')}</h2></div>
      ${heatmapHtml(cs, { noTitle: true })}</section>
      ${compareHistory(cs)}`;
    const C = window.FACharts;
    const bar = (el, key, signed) => C.barChart(document.getElementById(el), {
      labels: cs.map(c => c.name), values: cs.map(c => (c[key] === undefined ? null : c[key])), colors: cs.map((_, k) => PAL[k]),
      showValues: true, valueFormat: v => (signed && v > 0 ? '+' : '') + v + '%'
    });
    bar('cc-growth', 'marketGrowth', true); bar('cc-ig', 'relInterest', true); bar('cc-vol', 'volatility', false);
    decorateBlocks({ screen: 'compare', items: cs, title: `후보 비교 · ${cs.map(x => x.name).join('·')}`, key: `cmp:${ids.join(',')}` });
  }

  /** Report × item order matrix: whether the chosen items keep coming up across different questions. */
  function compareHistory(cs) {
    const all = [];
    S.convs.forEach(c => c.reports.forEach(r => all.push({ c, r })));
    const rel = all.filter(x => x.r.run && cs.some(it => (x.r.run.ids || []).includes(it.id)))
      .sort((a, b) => (b.c.updatedTs - a.c.updatedTs) || (b.r.no - a.r.no));
    const cell = (r, it) => { const k = (r.run.ids || []).indexOf(it.id); return k >= 0 ? `<b>${k + 1}번째</b>` : (r.run.na || []).includes(it.id) ? gradeBadge('N/A') : '<span class="na-text">—</span>'; };
    return `<section class="section intel-sec cmp-sec"><div class="section-title"><h2><img class="fx-ic" src="icons/flashlight.png" alt="" width="30" height="30">리서치 이력 비교</h2><span class="small">리포트 ${all.length}개 중 고른 품목이 들어간 ${rel.length}개 · — = 그 리포트에 없음</span></div><div class="cmp-hist-body">
      ${rel.length ? `<div class="table-wrap"><table class="cmp-table cmp-history"><thead><tr><th class="cmp-label">리포트 (질문)</th><th class="cmp-order">정렬 기준</th>${cs.map((it, k) => `<th class="cmp-col" style="--c:${PAL[k]};--c-soft:${PAL_SOFT[k]}">${esc(it.name)}</th>`).join('')}</tr></thead>
      <tbody>${rel.map(({ c, r }) => `<tr><td><a href="#report-${c.id}-${r.id}">${esc(r.question)}</a><div class="small">${esc(fullName(c, r))} · ${esc(r.createdAt)}</div></td><td class="small">${esc(r.subtitle)}</td>${cs.map((it, k) => `<td class="cmp-col" style="--c:${PAL[k]};--c-soft:${PAL_SOFT[k]}">${cell(r, it)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
        : '<p class="empty">고른 품목이 들어간 리포트가 없어요.</p>'}
      <p class="small" style="margin-top:8px">여러 질문에서 반복해서 앞쪽에 오르는 품목은 조사 우선순위를 높일 근거가 될 수 있지만, 순서는 질문 조건에 따라 달라지며 등급과 별개예요.</p></div></section>`;
  }

  /* ---- 즐겨찾기 › 리포트 (즐겨찾기한 생성 리포트만, 12/8 결정 ①) ---- */
  function screenReports(cid, rid) {
    const favs = favList();
    const itemsOf = r => (r.run.ids || []).map(id => byId[id]).filter(Boolean);
    const sel = rid ? favs.find(x => x.r.id === rid && x.c.id === cid) : null;
    const hay = x => [x.r.question, x.r.subtitle, x.c.title, '리포트 ' + x.r.no].concat(itemsOf(x.r).map(i => i.name)).join(' ').toLowerCase();
    const searchBox = `<label class="fav-search"><span class="sr-only">리포트 검색 (부제·질문·대화·품목)</span><svg class="fav-search-ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input class="input" id="fav-q" type="search" value="${esc(S.favQ || '')}"></label>`;
    const bindSearch = () => {
      const inp = document.getElementById('fav-q'), list = document.getElementById('fav-list');
      if (!inp || !list) return;
      const apply = () => {
        const q = (S.favQ || '').trim().toLowerCase();
        let n = 0;
        list.querySelectorAll('[data-hay]').forEach(li => { const ok = !q || li.dataset.hay.includes(q); li.hidden = !ok; if (ok) n++; });
        const none = document.getElementById('fav-none');
        if (none) none.hidden = n > 0;
      };
      inp.addEventListener('input', () => { S.favQ = inp.value; apply(); });
      apply();
    };
    const head = `<div class="page-head"><div><h1 class="menu-title"><img class="fx-ic" src="icons/package.png" alt="" width="30" height="30">즐겨찾기 · 리포트</h1><div class="sub">보석을 눌러 즐겨찾기한 완성 리포트를 모아 봐요. 초안은 들어가지 않아요.</div></div>${favs.length && !sel ? `<span class="small">${favs.length}개</span>` : ''}</div>`;
    if (sel) {
      const { c, r } = sel, its = itemsOf(r), charts = [];
      main().innerHTML = head + `
        <div class="fav-split ${S.favFold ? 'folded' : ''}">
          <section class="fav-main">
            <div class="fav-bar">
              ${its.length ? `<span class="fav-items"><span class="small">품목 보기</span>${its.map(i => `<button type="button" class="item-txt" data-item="${i.id}" aria-haspopup="dialog">${esc(i.name)}</button>${gradeBadge(i.grade)}`).join('')}</span>` : '<span></span>'}
              <span class="fav-actions"><a class="btn sm" href="#report-${c.id}-${r.id}">대화에서 열기</a>${r.run.oos ? '' : '<button type="button" class="btn sm primary" id="dl">다운로드</button>'}</span>
            </div>
            <article class="card report-doc fav-doc" id="report-doc">
              <header class="fav-doc-head"><span class="small">프레시 어드벤처 소싱 검토 리포트</span><h2>${esc(reportName(r, true))} · ${esc(r.subtitle)}${starBtn(c, r, 'title-star')}</h2>
                <span class="small">대화 '${esc(c.title)}' · 작성 ${esc(r.createdAt)} · 데이터 기준월 ${esc(D.meta.dataAsOf)}</span></header>
              <div class="card q-card q-green"><span class="q-label">질문</span><p class="q-text">“${esc(r.question)}”</p>
                ${r.run.oos ? '' : `<div class="table-wrap q-table"><table><thead><tr><th>항목</th><th>내용</th></tr></thead><tbody>
                  <tr><td>이렇게 이해했어요</td><td><b>${esc(r.run.label)}</b></td></tr>
                  <tr><td>관찰 기간</td><td>거래 ${esc(D.meta.marketPeriod)} · 관심 ${esc(D.meta.interestPeriod)}</td></tr>
                </tbody></table></div>`}</div>
              ${reportSections(r, charts)}</article>
          </section>
          <aside class="fav-side" aria-label="즐겨찾기한 리포트">
            <div class="fav-side-top">
              <button type="button" class="fav-fold" id="fav-fold" aria-expanded="${!S.favFold}" aria-controls="fav-side-body fav-list" title="${S.favFold ? '목록 펼치기' : '목록 접기'}" aria-label="${S.favFold ? '리포트 목록 펼치기' : '리포트 목록 접기'}">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M14.5 4.5v15"/><path class="fold-arrow" d="M8.5 10l2 2-2 2"/></svg>
            </button>
              <div class="fav-side-search" id="fav-side-body">${searchBox}</div>
            </div>
            <div class="fav-side-body">
            <ul class="fav-cards" id="fav-list">${favs.map(x => `<li data-hay="${esc(hay(x))}"><a class="fav-card ${x.r === r ? 'active' : ''}" href="#reports-${x.c.id}-${x.r.id}" title="${esc(x.r.question)}" ${x.r === r ? 'aria-current="page"' : ''}>
              <b class="fav-q">${esc(x.r.subtitle)}</b>
              <span class="fav-meta">${esc(fullName(x.c, x.r))} · ${esc(dayOf(x.r.createdAt))}</span></a></li>`).join('')}</ul>
            <p class="small fav-none" id="fav-none" hidden>찾는 리포트가 없어요.</p>
            </div>
          </aside>
        </div>`;
      charts.forEach(ch => pendingCharts.push({ el: ch.id, items: ch.items }));
      const dl = document.getElementById('dl');
      dl && dl.addEventListener('click', () => downloadModal(c, r));
      bindAsk();
      bindSearch();
      setupMemos(c, r);
      document.getElementById('fav-fold').addEventListener('click', e => {
        S.favFold = !S.favFold;
        const b = e.currentTarget;
        b.closest('.fav-split').classList.toggle('folded', S.favFold);
        b.setAttribute('aria-expanded', String(!S.favFold));
        b.title = S.favFold ? '목록 펼치기' : '목록 접기';
        b.setAttribute('aria-label', S.favFold ? '리포트 목록 펼치기' : '리포트 목록 접기');
      });
      return;
    }
    const row = ({ c, r }, href) => { const its = itemsOf(r); return `
      <li class="rep-row st-done has-star" data-hay="${esc(hay({ c, r }))}">
        <a class="rep-link fav-link" href="${href}" aria-label="${esc(reportName(r))} 열기">
          <span class="rep-main">
            <span class="rep-top"><b class="rep-name">${esc(c.title)}<span class="rep-sep" aria-hidden="true">›</span>리포트 ${r.no}</b>${r.subtitle && r.subtitle !== c.title ? `<span class="rep-sub">${esc(r.subtitle)}</span>` : ''}${demoTag(r)}</span>
            <span class="rep-q">“${esc(r.question)}”</span>
            <span class="rep-meta">${its.length ? `<span>품목 ${esc(its.slice(0, 4).map(i => i.name).join(', '))}${its.length > 4 ? ` 외 ${its.length - 4}` : ''}</span>` : ''}<span>${esc(r.createdAt)}</span></span>
          </span>
          <span class="rep-go" aria-hidden="true">›</span>
        </a>${starBtn(c, r, 'row-star')}
      </li>`; };
    const recent = [];
    S.convs.forEach(c => c.reports.forEach(r => { if (canFav(r) && !r.fav) recent.push({ c, r }); }));
    recent.sort((a, b) => (b.c.updatedTs - a.c.updatedTs) || (b.r.no - a.r.no));
    main().innerHTML = head + (favs.length
      ? `${searchBox}<ol class="rep-rows" id="fav-list">${favs.map(x => row(x, `#reports-${x.c.id}-${x.r.id}`)).join('')}</ol>
        <p class="notice na" id="fav-none" hidden>찾는 리포트가 없어요.</p>`
      : `<div class="empty-scene">${FAMascot.empty()}<p>아직 즐겨찾기한 리포트가 없어요. 완성된 리포트 제목 옆이나 대화 화면의 빈 보석을 누르면 여기에 모여요.</p></div>
        ${recent.length ? `<h2 class="fav-recent-h">최근 완성된 리포트</h2><ol class="rep-rows">${recent.slice(0, 3).map(x => row(x, `#report-${x.c.id}-${x.r.id}`)).join('')}</ol>` : ''}`);
    bindSearch();
  }

  /* ---- 안내 ---- */
  function screenHelp() {
    main().innerHTML = `
      <div class="page-head"><div><h1 class="menu-title"><img class="fx-ic" src="icons/world_map.png" alt="" width="30" height="30">안내</h1><div class="sub">프로토타입 v2 (2026-12-07 팀 결정 반영)</div></div></div>
      <div class="grid g2">
        <div class="card"><h2>이 화면은</h2><ul class="plain">
          <li>모든 수치·등급은 <b>합성(가상) 값</b>이에요. 실제 분석 결과가 아니에요.</li>
          <li>글꼴: 서비스 이름 <b>레코체</b>(출처: 레시피코리아), 그 밖은 모두 Pretendard(OFL). 아이콘: Microsoft Fluent Emoji 3D(MIT).</li>
          <li>AI 응답은 정해진 규칙으로 흉내 낸 시뮬레이션이에요. 실제 LLM을 호출하지 않아요.</li>
          <li>대화 기록은 이 브라우저에만 저장돼요. <button type="button" class="btn sm" id="reset">예시 대화로 초기화</button></li></ul></div>
        <div class="card"><h2>반영한 결정</h2><ul class="plain">
          <li>왼쪽 메뉴 (DESIGN §13.1, 12/9): AI 소싱 · 분석 도구(상품 인텔리전스 · 후보 비교 · 도입 검토 [2차 시연]) · 즐겨찾기(리포트) · 기록(대화). (12/11 '모아 보기' → '즐겨찾기') 도입 검토 기록은 2차 시연부터 기록·모아 보기에 들어가요</li>
          <li>12/11 (DESIGN v0.7): 브랜딩 글꼴 — 서비스 이름 레코체, 본문(KPI 포함) 모두 Pretendard · 사이드바 글자 왼쪽 끝 정렬 · 소싱 등급 근거 탭에 입력별 방향·백분위(등급 받은 품목 안의 위치) (main #119)</li>
          <li>12/10 (fe #30, 이선진 화면 구성): 도입 검토 = 도입 시뮬레이션 한 화면 — 왼쪽 '내 가정'(입력 4칸·출처와 확인 날짜·KAMIS 도매가·확인할 점), 오른쪽 결론 한 문장 · 매출 막대(발주 금액 → 고정비 → 이익, 손익분기 표시) · 지표 4개 · 매입가가 달라지면(낮을 때·입력값·높을 때). 계산은 sim-calc.js가 서버 대신 해요. 시연용 주소: <code>?sim=error</code> 서버 오류, <code>?sim=na</code> 변동성 값 없음</li>
          <li>12/10 (DESIGN v0.6): 서비스 이름 '프레시 어드벤처', AI 소싱 메뉴에 두더지 마스코트(다른 메뉴 선택과 구분되는 버튼 모양), 키 색 연두+갈색, 등급 배지 이모지 모양, 제목 앞 점 장식 → 탐험 이모지 아이콘(Fluent 3D, MIT), 리포트 '탐험 중' 땅굴 로딩(단계 = 보석), 빈 화면·잠금 화면 빈 땅굴 장면</li>
          <li>12/10 (fe #19·#21): 관심 추이 선·월별 계절 지수 대신 계절성 달력(관심 시작 주 · 출하 월) · 히트맵 색은 반올림 전 값으로, 범례 '빗금 = 가격 조사 없음' · 리포트 가격은 원/kg 대신 가격 변동성·최근 월 가격지수</li>
          <li>이번 주 AI 요약 아래에 신호 카드 3개(관심 급상승 · 곧 찾는 시기 · 거래 성장·관심 우위) · 품목 이름이 곧 키워드</li>
          <li>신호 기준 (MARKETING_ANALYTICS v0.8): 관심 급상승 = 다른 품목 대비 관심의 최근 2주 ÷ 직전 12주 1.6배 이상(저검색량 제외, 1.6~1.7배 경계 품목) · '제철'·'제철 끝물' 배지는 출하 시즌(BS02) 기준 · 다가오는 시즌 = 예년 상승 시작 주가 1~12주 뒤(4주 안 '지금 준비', 그 뒤 'n주 뒤 시작'), 배지 없이 [근거 보기]에 출하 시기</li>
          <li>12/9 (main #82): 상품 인텔리전스·후보 비교는 최근 7일 리포트 품목 + 이번 주 신호 카드 품목만 열려요 · 상품 탐색 화면 없음 · 상품 인텔리전스에 출하 시기 표시, '지금 출하 중인 과일' 예상 질문 · 미리 만든 리포트는 '예시 리포트(프로토타입)' (12/18 시연 한정) · 월별 가격 지수 히트맵(예시 값)</li>
          <li>[근거 보기] = 신호 하나를 크게 펼친 화면 + 위쪽 가로 탭 + 탭에 맞춘 예상 질문</li>
          <li>브리핑 질문을 누르면 질문창에 들어감 (쓰던 내용이 있으면 제안 줄로), 자동 실행 없음</li>
          <li>질문하면 기록의 새 대화 › [초안]으로 이동 — 초안은 10개 섹션에 무엇이 들어갈지 보여 주는 구성안, [리포트 생성하기]를 누르면 내용을 채움</li>
          <li>[리포트 생성하기]를 눌러야 리포트 · 수정은 @멘션으로 같은 대화에 새 리포트 추가 · 부제는 제목을 눌러 수정</li>
          <li>삭제는 휴지통 버튼 + 확인창, 초안이 연결되면 경고 문구 · 대화마다 리포트 접기, 전체 보기는 목록 안에서 스크롤</li></ul></div>
      </div>`;
    document.getElementById('reset').addEventListener('click', () => {
      openModal({ title: '예시 대화로 초기화할까요?', body: '<p>지금 대화 기록이 모두 지워지고 예시 대화로 돌아가요.</p>',
        actions: [{ label: '취소' }, { label: '초기화', kind: 'danger', fn: () => { S.convs = []; S.seq = 1; S.mention = null; seed(); save(); toast('예시 대화로 초기화했어요.'); render(); } }] });
    });
  }

  /* ================================================================
   * 9. Router
   * ================================================================ */
  function parseRoute() {
    const h = (location.hash || '#ai').slice(1);
    let m;
    if ((m = h.match(/^report-(c\d+)-(r\d+)$/))) return { name: 'report', cid: m[1], rid: m[2] };
    if ((m = h.match(/^chat-(c\d+)$/))) return { name: 'chat', cid: m[1] };
    if ((m = h.match(/^evidence-([a-z]+)$/))) return { name: 'evidence', id: m[1] };
    if ((m = h.match(/^item-([a-z]+)$/))) return { name: 'item', id: m[1] };
    if ((m = h.match(/^review(?:-([a-z]+))?$/))) return { name: 'review', id: m[1] || null };
    if ((m = h.match(/^intel(?:-([a-z]+))?$/))) return { name: 'intel', id: m[1] || null };
    if ((m = h.match(/^reports-(c\d+)-(r\d+)$/))) return { name: 'reports', cid: m[1], rid: m[2] };
    if (['history', 'help', 'compare', 'reports'].includes(h)) return { name: h };
    return { name: 'ai' };
  }

  function drawCharts() {
    pendingCharts.forEach(ch => {
      const el = document.getElementById(ch.el);
      if (!el) return;
      window.FACharts.lineChart(el, {
        labels: D.months,
        series: ch.items.map((it, k) => ({ name: it.name, values: it.price, color: PAL[k % PAL.length] })),
        unit: '원/kg', height: 220
      });
    });
    pendingCharts = [];
  }

  function render() {
    closeModal();
    clearMemoFloats();
    window.FACharts.hideTip && window.FACharts.hideTip();
    const r = parseRoute();
    pendingCharts = [];
    if (r.name === 'evidence') screenEvidence(r.id);
    else if (r.name === 'item') screenItem(r.id);
    else if (r.name === 'review') screenReview(r.id);
    else if (r.name === 'chat') screenChat(r.cid);
    else if (r.name === 'report') screenReport(r.cid, r.rid);
    else if (r.name === 'intel') screenIntel(r.id);
    else if (r.name === 'compare') screenCompare();
    else if (r.name === 'reports') screenReports(r.cid, r.rid);
    else if (r.name === 'history') screenHistory();
    else if (r.name === 'help') screenHelp();
    else screenAI();
    renderSidebar();
    drawCharts();
    let here = null;
    if (r.name === 'report' || (r.name === 'reports' && r.rid)) {
      const c = findConv(r.cid), rr = findReport(r.cid, r.rid);
      if (c && rr && !busy(rr) && !(rr.run && rr.run.oos) && (r.name === 'report' || rr.fav)) here = { c, r: rr };
    }
    mountBasket(here);
  }

  document.getElementById('main').addEventListener('click', e => {
    const cs = e.target.closest('[data-cmp-set]');
    if (cs) { S.compare = cs.dataset.cmpSet.split(',').filter(id => byId[id]).slice(0, 4); save(); return; }
    const pa = e.target.closest('[data-pool-all]');
    if (pa) { S.poolAll = pa.dataset.poolAll === '1'; render(); return; }
    const b = e.target.closest('[data-star]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const [cid, rid] = b.dataset.star.split(':');
    toggleFav(cid, rid);
    const y = window.scrollY;
    const cur = parseRoute();
    if (cur.name === 'reports' && cur.rid === rid && !findReport(cid, rid).fav) {
      const left = favList();
      location.hash = left.length ? `#reports-${left[0].c.id}-${left[0].r.id}` : '#reports';
      return;
    }
    if (cur.name === 'report') { b.outerHTML = starBtn(findConv(cid), findReport(cid, rid), 'title-star'); renderSidebar(); }
    else { render(); window.scrollTo(0, y); }
    const again = main().querySelector(`[data-star="${cid}:${rid}"]`); again && again.focus();
  });
  document.getElementById('sidebar').addEventListener('click', e => {
    const t = e.target.closest('[data-toggle]');
    if (t) {
      const cid = t.dataset.toggle, cur = parseRoute();
      const open = cid in S.open ? S.open[cid] : cur.cid === cid;
      S.open[cid] = !open;
      renderSidebar();
      const again = document.querySelector(`[data-toggle="${cid}"]`); again && again.focus();
      return;
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && S.expanded && !document.querySelector('.modal-backdrop') && parseRoute().name === 'ai') {
      const id = S.expanded; S.expanded = null; render(); const c = main().querySelector(`[data-open="${id}"]`); c && c.focus();
    }
  });
  window.addEventListener('hashchange', () => {
    if (parseRoute().name !== 'ai') S.expanded = null;
    render();
    window.scrollTo(0, 0);
    const ae = document.activeElement;
    if (ae && ae.id === 'q') ae.scrollIntoView({ block: 'center' });
    else if (!ae || ae === document.body) main().focus({ preventScroll: true });
  });

  if (!load()) { seed(); save(); }
  else { if (!S.seedV || S.seedV < 2) seedExtra(); if (S.seedV < 3) seedSim(); save(); }
  if ((S.seedV || 1) < 4) { seedFav(); save(); }
  if (S.seedV < 5) { seedDemo(); save(); }
  // A report left "running" by a closed tab finishes on load.
  S.convs.forEach(c => c.reports.forEach(r => { if (busy(r) && Date.now() - (startOf(r) || 0) > stepsOf(r).length * STEP_MS) r.status = 'done'; }));
  render();
})();
