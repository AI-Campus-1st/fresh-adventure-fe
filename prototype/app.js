/**
 * fresh-adventure — Concept Prototype: application logic.
 *
 * Structure (single file on purpose — prototype, no build step):
 *   1. Data access      — read-only helpers over window.FA_DATA (the authoritative mock dataset)
 *   2. Formatting       — display-only number/grade formatting
 *   3. Sourcing engine  — deterministic, rule-based simulation of the AI Sourcing Assistant
 *                         (interpret request → filter → order → attach evidence). It never
 *                         creates or changes grades or indicator values (PTS v0.3 draft §7.4, §8.3).
 *   4. Report builder   — turns a simulated run into a structured 9-section report
 *   5. Screens          — one render function per route
 *   6. Router & boot    — hash routing so the prototype works from file://
 *
 * No network calls, no storage APIs, no credentials.
 */
(function () {
  'use strict';

  /* ===================================================================
   * 1. Data access (read-only)
   * =================================================================== */
  const D = window.FA_DATA;
  const MONTHS = D.months;
  const CANDS = D.candidates;
  const byId = Object.fromEntries(CANDS.map(c => [c.id, c]));
  const srcById = Object.fromEntries(D.sources.map(s => [s.id, s]));
  const docById = Object.fromEntries(D.documents.map(d => [d.id, d]));
  const CATEGORIES = [...new Set(CANDS.map(c => c.category))];
  const GRADES = ['S', 'A', 'B', 'C', 'D', 'N/A'];
  const GRADE_RANK = { S: 0, A: 1, B: 2, C: 3, D: 4, 'N/A': 5 };
  const GRADE_MEANING = {
    S: '최우선 검토 대상', A: '높은 검토 우선순위', B: '일반 검토 우선순위',
    C: '신중한 검토 필요', D: '낮은 검토 우선순위', 'N/A': '근거 부족 — 등급 미발급'
  };
  const GRADED = CANDS.filter(c => c.grade !== 'N/A');
  const PERIOD = D.meta.observationPeriod;
  const PAL = window.FACharts.PALETTE;

  /** Months whose index values exist for a series (used to describe partial coverage). */
  function seriesRange(values) {
    const idx = values.map((v, i) => (v === null ? -1 : i)).filter(i => i >= 0);
    if (!idx.length) return null;
    return { from: MONTHS[idx[0]], to: MONTHS[idx[idx.length - 1]], count: idx.length };
  }

  /** Missing or limited evidence for a candidate (shared by briefing, detail, comparison). */
  function evidenceGaps(c) {
    const gaps = [];
    if (c.grade === 'N/A') c.naReasons.forEach(r => gaps.push(`${r.input}: ${r.detail}`));
    else {
      const miss = MONTHS.filter((_, i) => c.price[i] === null);
      if (miss.length) gaps.push(`가격 데이터 결측: ${miss[0]} ~ ${miss[miss.length - 1]} (${miss.length}개월) — 변동성은 나머지 ${24 - miss.length}개월로 산출`);
    }
    if (!c.documents.some(d => docById[d].type === '시장 리포트')) gaps.push('시장 리포트 근거 없음: 산업 문서·규제 문서만 연결됨');
    return gaps;
  }

  /* ===================================================================
   * 2. Formatting (display only)
   * =================================================================== */
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const NA_HTML = '<span class="na-text">데이터 없음</span>';
  function pct(v, signed = true) {
    if (v === null || v === undefined) return NA_HTML;
    const s = (signed && v > 0 ? '+' : '') + v.toFixed(1) + '%';
    return signed ? `<span class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${s}</span>` : s;
  }
  const pctText = (v, signed = true) => (v === null || v === undefined ? '데이터 없음' : (signed && v > 0 ? '+' : '') + v.toFixed(1) + '%');
  const num = (v, unit = '') => (v === null || v === undefined ? NA_HTML : Math.round(v).toLocaleString('ko-KR') + (unit ? ' ' + unit : ''));
  const numText = (v, unit = '') => (v === null || v === undefined ? '데이터 없음' : Math.round(v).toLocaleString('ko-KR') + (unit ? ' ' + unit : ''));
  const gradeClass = g => 'grade-' + (g === 'N/A' ? 'NA' : g);
  const gradeBadge = (g, lg) => `<span class="grade ${gradeClass(g)}${lg ? ' lg' : ''}" title="소싱 등급 ${g}: ${GRADE_MEANING[g]}">${g}</span>`;
  const monthsKo = arr => (arr ? arr.map(m => m + '월').join('·') : '데이터 없음');
  const srcName = id => (id ? srcById[id].name : '없음');
  const srcTag = id => (id ? `<span class="tag src" title="후보 출처 — 미연동">${esc(srcById[id].name)} (후보)</span>` : '<span class="tag">출처 없음</span>');
  const docTag = id => `<a class="tag doc" href="#/sources" title="${esc(docById[id].snippet)}">${esc(docById[id].title)}</a>`;
  const syn = '<span class="synthetic-tag">합성</span>';

  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* ===================================================================
   * 3. Sourcing engine (simulated AI — deterministic rules only)
   * =================================================================== */

  // Requests that fall outside PTS v0.3 draft §7.3 / §12.1 automation boundaries.
  const OUT_OF_SCOPE = [
    [/발주|주문/, '발주·주문 실행'], [/매출|판매량|판매 ?예측|수요 ?예측/, '실제 매출·판매량 예측'],
    [/수량|재고/, '매입 수량·재고 최적화'], [/마진|수익|이익|원가/, '수익성·마진·원가 산정'],
    [/협상|공급사 ?연락|거래처 ?연락/, '공급사 커뮤니케이션·협상'], [/광고 ?집행|광고비/, '광고 집행'],
    [/살까|사도 ?될까|매입해야|들여야/, '최종 도입 결정']
  ];
  const INTENTS = {
    interest: { re: /관심|검색|인기|뜨는|트렌드|화제/, label: '소비자 관심 증가' },
    momentum: { re: /모멘텀|급상승|급증|최근 3개월/, label: '최근 관심 모멘텀' },
    growth: { re: /성장|커지는|확대|유망/, label: '시장 성장' },
    stability: { re: /변동|안정|가격/, label: '가격 안정성' },
    seasonal: { re: /계절|시즌|시기|여름|겨울|봄|가을|연말|명절/, label: '계절성 (향후 3개월)' }
  };
  const CATEGORY_RE = {
    '유제품': /유제품|요거트|요구르트/, '냉동식품': /냉동/, '건강간식': /간식|스낵|과자|단백질바/,
    '음료': /음료|두유|드링크|대체유|밀크/, '간편식': /간편식|샐러드|도시락/, '건조식품': /건조|건과일|말린/
  };
  const TAG_RE = {
    '건강': /건강|헬시|웰빙|다이어트/, '고단백': /단백질|프로틴|고단백/, '저당': /저당|당류|제로/,
    '가공식품': /가공식품|가공/, '대체유': /대체유|식물성/, '과일': /과일|베리/
  };
  const GENERIC_RE = /식품|상품|품목|후보|소싱|먹거리/;
  // Upcoming season window relative to the prototype's "today" (2026-11): Dec, Jan, Feb.
  const UPCOMING = [12, 1, 2];

  /**
   * Translate a natural-language request into structured conditions.
   * Returns { status: 'ok' | 'out_of_scope' | 'unsupported', ... }.
   */
  function interpret(text, opts) {
    const t = (text || '').trim();
    if (!t) return { status: 'unsupported', reason: '요청이 비어 있습니다.' };
    const oos = OUT_OF_SCOPE.filter(([re]) => re.test(t)).map(([, label]) => label);
    if (oos.length) return { status: 'out_of_scope', text: t, matched: oos };

    const intents = Object.keys(INTENTS).filter(k => INTENTS[k].re.test(t));
    const categories = Object.keys(CATEGORY_RE).filter(k => CATEGORY_RE[k].test(t));
    const tags = Object.keys(TAG_RE).filter(k => TAG_RE[k].test(t));
    const names = CANDS.filter(c => t.includes(c.name.replace(/\s/g, '')) || t.includes(c.name)).map(c => c.id);
    const compare = /비교/.test(t);
    if (!intents.length && !categories.length && !tags.length && !names.length && !GENERIC_RE.test(t)) {
      return { status: 'unsupported', text: t, reason: '요청에서 프로토타입이 지원하는 소싱 조건(관심도·성장·가격 안정성·계절성·카테고리)을 찾지 못했습니다.' };
    }
    if (opts.category && !categories.includes(opts.category)) categories.push(opts.category);
    return { status: 'ok', text: t, intents, categories, tags, names, compare, minGrade: opts.minGrade || '', includeNA: opts.includeNA !== false };
  }

  /** Average of the seasonal index over the upcoming window (display ordering only). */
  const upcomingSeason = c => (c.indicators.seasonalIndex ? UPCOMING.reduce((a, m) => a + c.indicators.seasonalIndex[m - 1], 0) / UPCOMING.length : null);

  /**
   * Ordering key for a request. These keys only ORDER candidates that already have values
   * in the dataset; they are not new scores and never alter a grade.
   */
  function orderingFor(intents) {
    const I = c => c.indicators;
    if (intents.includes('seasonal')) return { label: '향후 3개월(12·1·2월) 계절 지수 평균', key: c => upcomingSeason(c) };
    if (intents.includes('growth') && intents.includes('stability'))
      return { label: '시장 성장·가격 안정성 지표 점수 평균 (예시 점수)', key: c => (c.subScores ? (c.subScores.marketGrowth + c.subScores.priceVolatility) / 2 : null) };
    if (intents.includes('momentum')) return { label: '최근 3개월 관심 모멘텀 (직전 3개월 대비)', key: c => I(c).momentum };
    if (intents.includes('growth') && intents.includes('interest'))
      return { label: '시장 성장·관심 증가 지표 점수 평균 (예시 점수)', key: c => (c.subScores ? (c.subScores.marketGrowth + c.subScores.interestGrowth) / 2 : null) };
    if (intents.includes('interest')) return { label: '소비자 관심 증가율 (전년 동기 대비)', key: c => I(c).interestGrowth };
    if (intents.includes('growth')) return { label: '시장 성장률 (최근 12개월)', key: c => I(c).marketGrowth };
    if (intents.includes('stability')) return { label: '가격 변동성 낮은 순', key: c => (I(c).priceVolatility === null ? null : -I(c).priceVolatility) };
    return { label: '소싱 등급 순 (데이터의 등급 그대로)', key: c => (c.grade === 'N/A' ? null : 10 - GRADE_RANK[c.grade] + (c.compositeExample || 0) / 1000) };
  }

  /** Run the full simulated workflow and return a result object (no side effects). */
  function runSourcing(q) {
    const match = c =>
      (!q.categories.length || q.categories.includes(c.category)) &&
      q.tags.every(tg => c.tags.includes(tg)) &&
      (!q.names.length || q.names.includes(c.id));
    const pool = CANDS.filter(match);
    const order = orderingFor(q.intents);
    let graded = pool.filter(c => c.grade !== 'N/A' && order.key(c) !== null);
    if (q.minGrade) graded = graded.filter(c => GRADE_RANK[c.grade] <= GRADE_RANK[q.minGrade]);
    graded.sort((a, b) => order.key(b) - order.key(a));
    const shortlist = graded.slice(0, 4);
    const na = q.includeNA ? pool.filter(c => c.grade === 'N/A') : [];
    const docs = [...new Set([...shortlist, ...na].flatMap(c => c.documents))];
    return {
      query: q, order, poolSize: pool.length, shortlist: shortlist.map(c => c.id),
      na: na.map(c => c.id), excluded: graded.slice(4).map(c => c.id), docs
    };
  }

  /** Evidence lines for one candidate, chosen by the request's intents. */
  function evidenceLines(c, intents) {
    const i = c.indicators, out = [];
    const want = k => !intents.length || intents.includes(k);
    if (want('growth')) out.push({ text: `시장 성장률 ${pctText(i.marketGrowth)} (최근 12개월 vs 직전 12개월)`, src: c.marketSrc });
    if (want('interest') || intents.includes('momentum')) out.push({ text: `소비자 관심 증가율 ${pctText(i.interestGrowth)} (최근 3개월, 전년 동기 대비) · 모멘텀 ${pctText(i.momentum)}`, src: c.interestSrc });
    if (want('stability')) out.push({ text: `가격 변동성 ${pctText(i.priceVolatility, false)} (24개월 변동계수)`, src: c.priceSrc });
    if (intents.includes('seasonal')) {
      const u = upcomingSeason(c);
      out.push({ text: `향후 3개월 계절 지수 평균 ${u === null ? '데이터 없음' : u.toFixed(0)} (100 = 연평균) · 피크 ${monthsKo(i.peakMonths)}`, src: c.interestSrc });
    }
    return out;
  }

  /* ===================================================================
   * 4. Report builder — structured sections rendered to HTML and plain text
   * =================================================================== */
  const reports = [];
  let reportSeq = 1;

  /**
   * Research history for one candidate, derived from all reports in this session
   * (saved samples + newly generated). Rank = position in that report's shortlist.
   */
  function historyFor(id) {
    return reports.map(r => {
      const k = r.shortlist.indexOf(id);
      if (k < 0 && !r.na.includes(id)) return null;
      return { r, rank: k >= 0 ? k + 1 : null };
    }).filter(Boolean);
  }
  /** Number of reports that cited a given source or document for a candidate. */
  const citedIn = (id, pred) => historyFor(id).filter(h => pred(h.r)).length;

  function buildReport(run, id, createdAt) {
    const q = run.query;
    const list = run.shortlist.map(k => byId[k]);
    const naList = run.na.map(k => byId[k]);
    const intentLabels = q.intents.map(k => INTENTS[k].label);
    const usedSrc = [...new Set(list.concat(naList).flatMap(c => [c.marketSrc, c.interestSrc, c.priceSrc]).filter(Boolean))];
    const top = list[0];
    const S = [];

    S.push({ title: '1. 요약 (Executive Summary)', blocks: [
      { type: 'p', text: list.length
        ? `요청 조건에 맞는 후보 ${run.poolSize}개 중 ${list.length}개를 "${run.order.label}" 기준으로 정리했다. 1순위 후보는 ${top.name}(소싱 등급 ${top.grade} · ${GRADE_MEANING[top.grade]})이다.`
        : '요청 조건에 맞는 등급 발급 후보가 없다.' },
      ...(naList.length ? [{ type: 'p', text: `${naList.map(c => c.name).join(', ')}은(는) 근거 부족으로 등급을 발급하지 않았다(N/A).` }] : []),
      { type: 'p', text: '소싱 등급은 상대적인 조사·검토 우선순위이며 판매 가능성, 수익성, 매입 수량을 의미하지 않는다. 최종 도입 결정은 MD가 한다.' }
    ] });

    S.push({ title: '2. 사용자 소싱 요청', blocks: [
      { type: 'kv', rows: [
        ['요청', q.text], ['해석된 의도', intentLabels.join(', ') || '일반 후보 탐색'],
        ['카테고리', q.categories.join(', ') || '전체'], ['속성 조건', q.tags.join(', ') || '없음'],
        ['정렬 기준', run.order.label], ['관찰 기간', PERIOD]
      ] }
    ] });

    S.push({ title: '3. 후보 shortlist', blocks: [
      { type: 'table', head: ['순위', '후보', '카테고리', '소싱 등급', '시장 성장률', '관심 증가율', '가격 변동성', '근거 상태'],
        rows: list.map((c, k) => [String(k + 1), c.name, c.category, c.grade, pctText(c.indicators.marketGrowth), pctText(c.indicators.interestGrowth), pctText(c.indicators.priceVolatility, false), c.evidenceStatus])
          .concat(naList.map(c => ['—', c.name, c.category, 'N/A', '데이터 없음', '데이터 없음', '데이터 없음', c.evidenceStatus])) }
    ] });

    S.push({ title: '4. 비즈니스 분석', blocks: [
      { type: 'ul', items: list.map(c => {
        const i = c.indicators;
        return `${c.name}: 최근 12개월 시장 규모 ${numText(i.marketSizeLast12, '억원')}, 시장 성장률 ${pctText(i.marketGrowth)}, 최근 3개월 평균 가격 ${numText(i.priceLatest, '원/100g')}(전년 동기 대비 ${pctText(i.priceChange)}), 가격 변동성 ${pctText(i.priceVolatility, false)} — 출처: ${srcName(c.marketSrc)}, ${srcName(c.priceSrc)} (후보)`;
      }) },
      { type: 'p', text: '시장 가격은 시장 평균 판매가이며 개별 사업자의 매입 원가나 마진이 아니다.' }
    ] });

    S.push({ title: '5. 마케팅 분석', blocks: [
      { type: 'ul', items: list.map(c => {
        const i = c.indicators;
        return `${c.name}: 최근 3개월 관심 지수 ${i.interestLatest}, 관심 증가율 ${pctText(i.interestGrowth)}, 모멘텀 ${pctText(i.momentum)}, 계절성 강도 ${i.seasonalityStrength ?? '데이터 없음'}(피크 ${monthsKo(i.peakMonths)}) — 출처: ${srcName(c.interestSrc)} (후보)`;
      }) },
      { type: 'p', text: '관심 지수는 상대지수이며 판매량, 구매 확률, 시장 점유율이 아니다.' }
    ] });

    S.push({ title: '6. 소싱 등급 설명', blocks: [
      { type: 'ul', items: list.map(c => `${c.name} — 등급 ${c.grade}: 예시 지표 점수 시장 성장 ${c.subScores.marketGrowth}, 관심 증가 ${c.subScores.interestGrowth}, 가격 안정성 ${c.subScores.priceVolatility} (평가 후보 ${GRADED.length}개 내 상대 순위 기반)`)
        .concat(naList.map(c => `${c.name} — N/A: ${c.naReasons.map(r => r.detail).join(' / ')}`)) },
      { type: 'p', text: '지표 점수와 등급 구간은 프로토타입 예시이며 확정된 산식·가중치·임계값이 아니다. 등급은 데이터에서 읽은 값이며 AI 시뮬레이션이 변경하지 않았다.' }
    ] });

    S.push({ title: '7. 근거 자료 및 출처', blocks: [
      { type: 'ul', items: usedSrc.map(s => `[데이터] ${srcById[s].name} — ${srcById[s].dataType} · 상태: ${srcById[s].status}`)
        .concat(run.docs.map(d => `[문서] ${docById[d].title} · ${docById[d].publisher} · ${docById[d].date}`)) },
      { type: 'p', text: '모든 데이터 값과 문서는 합성(가상) 자료이며, 출처는 검증되지 않은 후보 출처다.' }
    ] });

    S.push({ title: '8. 리스크 및 한계', blocks: [
      { type: 'ul', items: list.concat(naList).map(c => `${c.name}: ${c.concerns.join('; ')}`).concat([
        '단일 플랫폼 관심 데이터는 전체 시장을 대표하지 않을 수 있다.',
        '등급은 평가 후보군과 관찰 기간 내 상대 비교이며, 후보 구성이 바뀌면 달라질 수 있다.'
      ]) }
    ] });

    S.push({ title: '9. 추가 조사 권장 사항', blocks: [
      { type: 'ul', items: list.concat(naList).map(c => `${c.name}: ${c.needs.join(', ')}`).concat([
        '공급 조건·매입 원가·물류 확인은 이 서비스의 범위 밖이며 MD가 직접 수행한다.'
      ]) }
    ] });

    return {
      id: id || 'RPT-' + String(reportSeq++).padStart(3, '0'), createdAt: createdAt || nowStamp(), query: q.text,
      candidates: run.shortlist.concat(run.na), shortlist: run.shortlist.slice(), na: run.na.slice(), docs: run.docs.slice(),
      orderLabel: run.order.label, sections: S, sample: !!id
    };
  }

  function nowStamp() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function reportToHtml(r) {
    const blocks = b => {
      if (b.type === 'p') return `<p>${esc(b.text)}</p>`;
      if (b.type === 'ul') return `<ul>${b.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
      if (b.type === 'kv') return `<dl class="interp">${b.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
      if (b.type === 'table') return `<div class="table-wrap"><table><thead><tr>${b.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(row => `<tr>${row.map((v, k) => `<td>${k === 3 ? gradeBadge(v) : esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      return '';
    };
    return r.sections.map(s => `<h2 id="${r.id}-${s.title.split('.')[0]}">${esc(s.title)}</h2>${s.blocks.map(blocks).join('')}`).join('');
  }

  function reportToText(r) {
    const lines = [`fresh-adventure 소싱 리서치 리포트 (${r.id})`, `[Concept Prototype — Synthetic Data Only · 시뮬레이션 생성]`, `생성: ${r.createdAt}`, ''];
    r.sections.forEach(s => {
      lines.push('## ' + s.title);
      s.blocks.forEach(b => {
        if (b.type === 'p') lines.push(b.text);
        if (b.type === 'ul') b.items.forEach(x => lines.push('- ' + x));
        if (b.type === 'kv') b.rows.forEach(([k, v]) => lines.push(`- ${k}: ${v}`));
        if (b.type === 'table') { lines.push('| ' + b.head.join(' | ') + ' |'); lines.push('|' + b.head.map(() => ' --- |').join('')); b.rows.forEach(row => lines.push('| ' + row.join(' | ') + ' |')); }
      });
      lines.push('');
    });
    return lines.join('\n');
  }

  // Saved sample reports are produced by the same engine, so they always match the dataset.
  D.sampleQueries.forEach(s => {
    const q = interpret(s.query, {});
    reports.push(buildReport(runSourcing(q), s.id, s.createdAt));
  });

  /* ===================================================================
   * 5. Screens
   * =================================================================== */
  const state = {
    compare: [],          // candidate ids selected for comparison (max 4), in selection order
    lastRun: null,        // last simulated AI result
    aiForm: { text: '', category: '', minGrade: '', includeNA: true },
    explorer: { q: '', cat: '', grade: '', growth: '', interest: '', price: '', sort: 'grade', dir: 1 },
    timers: []
  };
  const main = () => document.getElementById('main');
  const clearTimers = () => { state.timers.forEach(clearTimeout); state.timers = []; };

  function pageHead(title, sub, right = '') {
    return `<div class="page-head"><div><h1>${title}</h1><div class="sub">${sub}</div></div>${right}</div>`;
  }
  const freshness = () => `<span class="small">데이터 기준월 ${D.meta.dataAsOf} · 갱신 ${D.meta.lastUpdated} ${syn}</span>`;

  function addToCompare(id, silent) {
    if (state.compare.includes(id)) return true;
    if (state.compare.length >= 4) { toast('비교는 최대 4개 후보까지 가능합니다.'); return false; }
    state.compare.push(id);
    if (!silent) toast(`${byId[id].name}을(를) 비교 목록에 추가했습니다. (${state.compare.length}/4)`);
    return true;
  }

  /* ---------- Screen 01: AI Sourcing Assistant ---------- */
  const SUGGESTED = [
    '최근 소비자 관심도가 증가하는 가공식품을 찾아줘.',
    '시장 성장률이 높고 가격 변동성이 낮은 상품군을 비교해줘.',
    '계절성을 고려한 신규 식품 소싱 후보를 추천해줘.',
    '최근 성장세가 나타나는 건강 관련 식품을 분석해줘.'
  ];
  /**
   * Sourcing Briefing — "signals worth reviewing this week".
   * Each signal is a fixed selection rule over existing indicator values (display only).
   * Signals are review prompts, never purchase recommendations; each links to a research query.
   */
  function briefingSignals() {
    const top = (arr, key, n = 3) => [...arr].sort((a, b) => key(b) - key(a)).slice(0, n);
    return [
      { id: 'momentum', title: '관심 급상승', rule: '최근 3개월 관심이 직전 3개월보다 가장 많이 오른 후보',
        items: top(GRADED, c => c.indicators.momentum).map(c => ({ c, value: '모멘텀 ' + pctText(c.indicators.momentum) })),
        note: '계절 요인이 섞여 있을 수 있습니다.', query: '최근 관심 모멘텀이 강한 후보를 찾아줘.' },
      { id: 'season', title: '다가오는 시즌 (12·1·2월)', rule: '향후 3개월 계절 지수 평균이 높은 후보 (100 = 연평균)',
        items: top(GRADED, c => upcomingSeason(c)).map(c => ({ c, value: '계절 지수 ' + upcomingSeason(c).toFixed(0) })),
        note: '과거 2년 패턴 기준이며 올해 수요를 예측하지 않습니다.', query: '다가오는 겨울 시즌에 관심이 높아지는 후보를 찾아줘.' },
      { id: 'growth', title: '성장·관심 동반 상승', rule: '시장 성장률 10% 이상 · 관심 증가율 15% 이상',
        items: GRADED.filter(c => c.indicators.marketGrowth >= 10 && c.indicators.interestGrowth >= 15)
          .sort((a, b) => b.indicators.marketGrowth - a.indicators.marketGrowth).slice(0, 4)
          .map(c => ({ c, value: `성장 ${pctText(c.indicators.marketGrowth)} · 관심 ${pctText(c.indicators.interestGrowth)}` })),
        note: '구간은 브리핑용 예시이며 등급 기준이 아닙니다.', query: '시장 성장률과 소비자 관심도가 모두 높은 후보를 찾아줘.' },
      { id: 'gaps', title: '근거 보강 필요', rule: '등급이 없거나 근거가 일부 빠진 후보',
        items: CANDS.filter(c => evidenceGaps(c).length).sort((a, b) => GRADE_RANK[b.grade] - GRADE_RANK[a.grade])
          .map(c => ({ c, value: c.grade === 'N/A' ? `필수 입력 ${c.naReasons.length}건 부족` : evidenceGaps(c)[0].split(':')[0] })),
        note: '근거가 확보되기 전에는 판단을 보류합니다.', link: '#/sources' }
    ];
  }

  function briefingHtml() {
    const cards = briefingSignals().map(sg => `
      <article class="card brief-card" data-signal="${sg.id}">
        <h3>${sg.title}</h3>
        <p class="small" style="margin:0 0 8px">${sg.rule}</p>
        <ul class="brief-list">${sg.items.map(({ c, value }) => `
          <li><span class="bn"><a href="#/intel/${c.id}">${esc(c.name)}</a> ${gradeBadge(c.grade)}</span>
            <span class="brief-val">${esc(value)}</span>${FACharts.sparkline(c.interest.slice(-12), PAL[0])}</li>`).join('')}</ul>
        <p class="small" style="margin:8px 0">${sg.note}</p>
        ${sg.query ? `<button type="button" class="btn sm" data-suggest="${esc(sg.query)}">이 신호로 리서치</button>` : `<a class="btn sm" href="${sg.link}">근거 출처 확인</a>`}
      </article>`).join('');
    return `<section class="section" id="briefing">
      <div class="section-title"><h2>이번 주 소싱 브리핑</h2><span class="small">검토 신호 — 구매 추천 아님 · 기준월 ${D.meta.dataAsOf} ${syn} · 선은 최근 12개월 관심 지수</span></div>
      <div class="grid g4">${cards}</div></section>`;
  }

  const STEPS = ['소싱 의도 해석', '후보 카테고리 식별', '분석 지표 조회', '근거 문서 검색', '소싱 후보 비교', '근거 기반 결과 생성'];

  function screenAI() {
    const f = state.aiForm;
    main().innerHTML = `
      <section class="card hero">
        <span class="sim-label">시뮬레이션 — 실제 AI·LLM 미연결</span>
        <h1 style="margin-top:10px">어떤 상품을 소싱 검토하고 싶으신가요?</h1>
        <p class="muted">자연어로 요청하면 소싱 조건을 해석하고, 상품 인텔리전스의 지표·소싱 등급과 근거 문서를 모아 검토 후보를 정리합니다. 최종 도입 결정은 MD가 합니다.</p>
        <form class="ask" id="ask-form">
          <label for="ask-text" class="small">소싱 요청</label>
          <textarea id="ask-text" placeholder="예: 최근 소비자 관심도가 증가하는 가공식품을 찾아줘.">${esc(f.text)}</textarea>
          <div class="ask-row">
            <div class="filters">
              <label>카테고리 (선택)
                <select class="input" id="ask-cat"><option value="">전체</option>${CATEGORIES.map(c => `<option ${f.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
              </label>
              <label>최소 소싱 등급 (선택)
                <select class="input" id="ask-grade"><option value="">제한 없음</option>${['S', 'A', 'B', 'C'].map(g => `<option value="${g}" ${f.minGrade === g ? 'selected' : ''}>${g} 이상</option>`).join('')}</select>
              </label>
              <label style="flex-direction:row;align-items:center;gap:6px;margin-top:14px"><input type="checkbox" id="ask-na" ${f.includeNA ? 'checked' : ''}> 근거 부족(N/A) 후보도 표시</label>
            </div>
            <button class="btn primary" type="submit" id="ask-run">리서치 실행</button>
          </div>
        </form>
        <div style="margin-top:12px">
          <div class="small" style="margin-bottom:6px">예시 질의</div>
          <div class="chips">${SUGGESTED.map(s => `<button type="button" class="chip" data-suggest="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        </div>
      </section>
      ${briefingHtml()}
      <section id="ai-run" class="section" aria-live="polite"></section>`;

    const form = document.getElementById('ask-form');
    const read = () => {
      f.text = document.getElementById('ask-text').value;
      f.category = document.getElementById('ask-cat').value;
      f.minGrade = document.getElementById('ask-grade').value;
      f.includeNA = document.getElementById('ask-na').checked;
    };
    form.addEventListener('submit', e => { e.preventDefault(); read(); startRun(); });
    document.getElementById('ask-text').addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); read(); startRun(); }
    });
    main().querySelectorAll('[data-suggest]').forEach(b => b.addEventListener('click', () => {
      document.getElementById('ask-text').value = b.dataset.suggest; read(); startRun();
    }));
    if (state.lastRun) renderRunResult(state.lastRun);
  }

  /** Animate the 6 workflow steps, then render the deterministic result. */
  function startRun() {
    clearTimers();
    const f = state.aiForm;
    const q = interpret(f.text, { category: f.category, minGrade: f.minGrade, includeNA: f.includeNA });
    const box = document.getElementById('ai-run');
    if (q.status !== 'ok') { state.lastRun = { q }; renderRunResult(state.lastRun); return; }
    const run = runSourcing(q);
    const details = [
      `의도: ${q.intents.map(k => INTENTS[k].label).join(', ') || '일반 후보 탐색'}${q.tags.length ? ' · 속성: ' + q.tags.join(', ') : ''}`,
      `카테고리: ${q.categories.join(', ') || '전체'} → 조건 일치 후보 ${run.poolSize}개`,
      `시장·관심·가격 지표 조회 (mock-data.js, 기준월 ${D.meta.dataAsOf})`,
      `가상 문서 ${run.docs.length}건 검색`,
      `정렬 기준: ${run.order.label}`,
      `후보 ${run.shortlist.length}개 · N/A ${run.na.length}개 정리`
    ];
    document.getElementById('ask-run').disabled = true;
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    box.innerHTML = `<div class="card"><h2>리서치 진행 중 <span class="sim-label">시뮬레이션</span></h2><ol class="steps" id="steps">${STEPS.map((s, k) => `<li data-k="${k}"><span class="dot"></span><span>${s}<div class="detail"></div></span></li>`).join('')}</ol></div>`;
    const lis = box.querySelectorAll('#steps li');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stepMs = reduce ? 60 : 420;
    STEPS.forEach((_, k) => {
      state.timers.push(setTimeout(() => {
        if (k > 0) { lis[k - 1].className = 'done'; lis[k - 1].querySelector('.dot').textContent = '✓'; }
        lis[k].className = 'run';
        lis[k].querySelector('.detail').textContent = details[k];
      }, k * stepMs));
    });
    state.timers.push(setTimeout(() => {
      const btn = document.getElementById('ask-run');
      if (btn) btn.disabled = false;
      state.lastRun = { q, run };
      renderRunResult(state.lastRun);
    }, STEPS.length * stepMs + 100));
  }

  function renderRunResult(res) {
    const box = document.getElementById('ai-run');
    if (!box) return;
    const q = res.q;
    if (q.status === 'out_of_scope') {
      box.innerHTML = `<div class="notice warn"><b>이 요청은 fresh-adventure의 범위를 벗어납니다.</b><br>
        감지된 항목: ${q.matched.map(esc).join(', ')}. fresh-adventure는 소싱 조사·분석·근거 정리를 돕지만, ${q.matched.map(esc).join(', ')}은(는) 수행하지 않습니다(PTS v0.3 초안 §7.3, §12.1).
        <br>대신 "관심도가 증가하는 후보", "가격 변동성이 낮은 후보"처럼 조사 조건으로 요청해 보세요.</div>`;
      return;
    }
    if (q.status === 'unsupported') {
      box.innerHTML = `<div class="notice warn"><b>프로토타입의 시뮬레이션 범위를 벗어난 요청입니다.</b><br>${esc(q.reason)}<br>
        이 프로토타입은 실제 AI가 아니라 사전 정의된 규칙으로 동작합니다. 지원 조건: 소비자 관심 증가, 시장 성장, 가격 안정성, 계절성, 카테고리(${CATEGORIES.join(', ')}), 속성(건강·고단백·저당·가공식품·대체유·과일).</div>`;
      return;
    }
    const run = res.run;
    const list = run.shortlist.map(k => byId[k]);
    const naList = run.na.map(k => byId[k]);
    const cards = list.map((c, k) => `
      <article class="result-card">
        <div class="head"><div><div class="rank">${k + 1}순위 · ${esc(c.category)}</div><h3 style="margin:0">${esc(c.name)}</h3></div>${gradeBadge(c.grade)}</div>
        <p class="small" style="margin:0">${esc(c.summary)}</p>
        <ul>${evidenceLines(c, q.intents).map(l => `<li>${esc(l.text)}<br>${srcTag(l.src)}</li>`).join('')}</ul>
        <div class="kw">${c.documents.map(docTag).join('')}</div>
        <div class="actions">
          <a class="btn sm" href="#/intel/${c.id}">상세 분석</a>
          <button class="btn sm" data-add="${c.id}">비교에 추가</button>
        </div>
      </article>`).join('');
    const naHtml = naList.length ? `
      <div class="notice na" style="margin-top:12px"><b>등급 미발급 (N/A) — 근거 부족</b>
        ${naList.map(c => `<div style="margin-top:6px">${gradeBadge('N/A')} <b>${esc(c.name)}</b>: ${c.naReasons.map(r => esc(r.detail)).join(' / ')} · <a href="#/intel/${c.id}">왜 등급이 없나요?</a></div>`).join('')}
        <div class="small" style="margin-top:6px">누락된 입력은 임의로 채우지 않습니다. 근거가 확보되면 다시 평가됩니다.</div>
      </div>` : '';
    box.innerHTML = `
      <div class="card">
        <div class="section-title"><h2>리서치 결과</h2><span class="sim-label">시뮬레이션 응답 — 규칙 기반, 실제 AI 연구 아님</span></div>
        <dl class="interp">
          <dt>요청</dt><dd>${esc(q.text)}</dd>
          <dt>해석된 의도</dt><dd>${q.intents.map(k => INTENTS[k].label).join(', ') || '일반 후보 탐색'}</dd>
          <dt>조건</dt><dd>카테고리 ${esc(q.categories.join(', ') || '전체')} · 속성 ${esc(q.tags.join(', ') || '없음')}${q.minGrade ? ' · 등급 ' + q.minGrade + ' 이상' : ''}</dd>
          <dt>정렬 기준</dt><dd>${esc(run.order.label)}</dd>
          <dt>관찰 기간</dt><dd>${PERIOD}</dd>
        </dl>
        <p style="margin-top:12px">${list.length
          ? `조건에 맞는 후보 ${run.poolSize}개 중 상위 ${list.length}개를 정리했습니다. 소싱 등급은 상품 인텔리전스 데이터에서 읽어온 값이며, 이 응답은 등급을 계산하거나 바꾸지 않습니다.${run.excluded.length ? ` (나머지 ${run.excluded.length}개는 상품 탐색에서 확인)` : ''}`
          : '조건에 맞는 등급 발급 후보가 없습니다. 조건을 완화하거나 카테고리를 바꿔 보세요.'}</p>
      </div>
      ${list.length ? `<div class="grid g2" style="margin-top:12px">${cards}</div>` : ''}
      ${naHtml}
      <div class="filters" style="margin-top:16px">
        ${list.length ? `<button class="btn primary" id="gen-report">이 결과로 리포트 생성</button>` : ''}
        ${list.length >= 2 ? `<button class="btn" id="cmp-all">상위 후보 비교</button>` : ''}
        <span class="small">추천은 검토 우선순위 제안이며 구매 권고가 아닙니다.</span>
      </div>`;
    box.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => addToCompare(b.dataset.add)));
    const gen = document.getElementById('gen-report');
    if (gen) gen.addEventListener('click', () => {
      const r = buildReport(run);
      reports.unshift(r);
      location.hash = '#/reports/' + r.id;
      toast('리포트를 생성했습니다 (시뮬레이션).');
    });
    const ca = document.getElementById('cmp-all');
    if (ca) ca.addEventListener('click', () => { state.compare = run.shortlist.slice(0, 4); location.hash = '#/compare'; });
  }

  function bindRowNav() {
    main().querySelectorAll('tr[data-go]').forEach(tr => tr.addEventListener('click', e => {
      if (e.target.closest('a,button,input')) return;
      location.hash = '#/intel/' + tr.dataset.go;
    }));
  }

  /* ---------- Screen 03: Product Explorer ---------- */
  const COLS = [
    { key: 'name', label: '후보', get: c => c.name },
    { key: 'category', label: '카테고리', get: c => c.category },
    { key: 'grade', label: '소싱 등급', get: c => GRADE_RANK[c.grade] },
    { key: 'growth', label: '시장 성장률', get: c => c.indicators.marketGrowth, num: true },
    { key: 'interest', label: '소비자 관심 (증가율)', get: c => c.indicators.interestGrowth, num: true },
    { key: 'vol', label: '가격 변동성', get: c => c.indicators.priceVolatility, num: true },
    { key: 'evidence', label: '근거 상태', get: c => ({ '충분': 0, '부분': 1, '부족': 2 }[c.evidenceStatus]) }
  ];
  const RANGE = {
    growth: { high: v => v >= 10, mid: v => v >= 0 && v < 10, neg: v => v < 0 },
    interest: { up: v => v >= 15, mild: v => v >= 0 && v < 15, down: v => v < 0 },
    price: { stable: v => v < 5, mid: v => v >= 5 && v < 10, volatile: v => v >= 10 }
  };
  const inRange = (group, sel, v) => !sel || (sel === 'na' ? v === null : v !== null && RANGE[group][sel](v));

  function screenExplorer() {
    const s = state.explorer;
    const opt = (val, label, cur) => `<option value="${val}" ${cur === val ? 'selected' : ''}>${label}</option>`;
    main().innerHTML = pageHead('상품 탐색', '소싱 후보를 검색·필터링하고, 2–4개를 선택해 비교합니다.', freshness()) + `
      <div class="card">
        <div class="filters">
          <label>검색<input class="input" id="ex-q" placeholder="후보명 또는 키워드" value="${esc(s.q)}"></label>
          <label>카테고리<select class="input" id="ex-cat">${opt('', '전체', s.cat)}${CATEGORIES.map(c => opt(c, c, s.cat)).join('')}</select></label>
          <label>소싱 등급<select class="input" id="ex-grade">${opt('', '전체', s.grade)}${GRADES.map(g => opt(g, g, s.grade)).join('')}</select></label>
          <label>시장 성장률<select class="input" id="ex-growth">${opt('', '전체', s.growth)}${opt('high', '높음 (≥10%)', s.growth)}${opt('mid', '보통 (0–10%)', s.growth)}${opt('neg', '감소 (<0%)', s.growth)}${opt('na', '데이터 없음', s.growth)}</select></label>
          <label>소비자 관심<select class="input" id="ex-interest">${opt('', '전체', s.interest)}${opt('up', '상승 (≥15%)', s.interest)}${opt('mild', '완만 (0–15%)', s.interest)}${opt('down', '하락 (<0%)', s.interest)}${opt('na', '데이터 없음', s.interest)}</select></label>
          <label>가격 안정성<select class="input" id="ex-price">${opt('', '전체', s.price)}${opt('stable', '안정 (변동성 <5%)', s.price)}${opt('mid', '보통 (5–10%)', s.price)}${opt('volatile', '변동 큼 (≥10%)', s.price)}${opt('na', '데이터 없음', s.price)}</select></label>
          <button class="btn sm" id="ex-reset" style="align-self:flex-end">필터 초기화</button>
        </div>
        <p class="small" style="margin:10px 0 0">필터 구간은 탐색 편의를 위한 예시 구간이며 등급 기준이 아닙니다. 관심 증가율은 최근 3개월의 전년 동기 대비, 가격 변동성은 24개월 변동계수(CV)입니다.</p>
      </div>
      <div class="section-title section"><h2 id="ex-count"></h2><span class="small">행을 클릭하면 상세 분석으로 이동합니다.</span></div>
      <div class="table-wrap"><table id="ex-table"></table></div>
      <div id="cmp-bar"></div>`;
    const bind = (id, key, ev = 'change') => document.getElementById(id).addEventListener(ev, e => { s[key] = e.target.value; drawExplorer(); });
    bind('ex-q', 'q', 'input'); bind('ex-cat', 'cat'); bind('ex-grade', 'grade'); bind('ex-growth', 'growth'); bind('ex-interest', 'interest'); bind('ex-price', 'price');
    document.getElementById('ex-reset').addEventListener('click', () => { Object.assign(s, { q: '', cat: '', grade: '', growth: '', interest: '', price: '' }); screenExplorer(); });
    drawExplorer();
  }

  function drawExplorer() {
    const s = state.explorer;
    const q = s.q.trim().toLowerCase();
    let rows = CANDS.filter(c =>
      (!q || (c.name + ' ' + c.category + ' ' + c.tags.join(' ') + ' ' + c.keywords.join(' ')).toLowerCase().includes(q)) &&
      (!s.cat || c.category === s.cat) && (!s.grade || c.grade === s.grade) &&
      inRange('growth', s.growth, c.indicators.marketGrowth) &&
      inRange('interest', s.interest, c.indicators.interestGrowth) &&
      inRange('price', s.price, c.indicators.priceVolatility));
    const col = COLS.find(x => x.key === s.sort);
    rows.sort((a, b) => {
      const va = col.get(a), vb = col.get(b);
      if (va === null && vb === null) return 0;
      if (va === null) return 1;            // missing values always last
      if (vb === null) return -1;
      return (typeof va === 'string' ? va.localeCompare(vb, 'ko') : va - vb) * s.dir;
    });
    document.getElementById('ex-count').textContent = `후보 ${rows.length}개`;
    const arrow = k => (s.sort === k ? `<span class="arrow">${s.dir > 0 ? '▲' : '▼'}</span>` : '');
    document.getElementById('ex-table').innerHTML = `
      <thead><tr><th><span class="small">비교</span></th>${COLS.map(c => `<th class="sortable${c.num ? ' num' : ''}" data-sort="${c.key}" tabindex="0" aria-sort="${s.sort === c.key ? (s.dir > 0 ? 'ascending' : 'descending') : 'none'}">${c.label}${arrow(c.key)}</th>`).join('')}</tr></thead>
      <tbody>${rows.length ? rows.map(c => `
        <tr class="clickable${state.compare.includes(c.id) ? ' selected' : ''}" data-go="${c.id}">
          <td><input type="checkbox" aria-label="${esc(c.name)} 비교 선택" data-pick="${c.id}" ${state.compare.includes(c.id) ? 'checked' : ''}></td>
          <td><b>${esc(c.name)}</b><div class="small">${c.id}</div></td>
          <td>${c.category}</td><td>${gradeBadge(c.grade)}</td>
          <td class="num">${pct(c.indicators.marketGrowth)}</td><td class="num">${pct(c.indicators.interestGrowth)}</td>
          <td class="num">${pct(c.indicators.priceVolatility, false)}</td>
          <td>${c.evidenceStatus}${c.grade === 'N/A' ? ' <span class="small">· 등급 미발급</span>' : ''}</td>
        </tr>`).join('') : `<tr><td colspan="8" class="empty">조건에 맞는 후보가 없습니다.</td></tr>`}</tbody>`;
    document.querySelectorAll('#ex-table th[data-sort]').forEach(th => {
      const go = () => { const k = th.dataset.sort; s.dir = s.sort === k ? -s.dir : 1; s.sort = k; drawExplorer(); };
      th.addEventListener('click', go);
      th.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    document.querySelectorAll('#ex-table [data-pick]').forEach(cb => cb.addEventListener('change', () => {
      const id = cb.dataset.pick;
      if (cb.checked) { if (!addToCompare(id, true)) cb.checked = false; }
      else state.compare = state.compare.filter(x => x !== id);
      drawExplorer();
    }));
    bindRowNav();
    drawCompareBar();
  }

  function drawCompareBar() {
    const bar = document.getElementById('cmp-bar');
    if (!bar) return;
    const n = state.compare.length;
    bar.innerHTML = n ? `<div class="compare-bar"><span>${n}개 선택됨 — ${state.compare.map(id => esc(byId[id].name)).join(', ')} <span style="opacity:.7">(2–4개 비교 가능)</span></span>
      <span class="filters"><button class="btn sm" id="cmp-clear">선택 해제</button><button class="btn sm primary" id="cmp-go" ${n < 2 ? 'disabled' : ''}>비교하기</button></span></div>` : '';
    if (!n) return;
    document.getElementById('cmp-clear').addEventListener('click', () => { state.compare = []; drawExplorer(); });
    document.getElementById('cmp-go').addEventListener('click', () => { location.hash = '#/compare'; });
  }

  /* ---------- Screen 04: Product Intelligence ---------- */
  function screenIntel(id) {
    const c = byId[id] || byId['C03'];
    const i = c.indicators, isNA = c.grade === 'N/A';
    const intR = seriesRange(c.interest), priceR = seriesRange(c.price), mktR = seriesRange(c.market);
    const rangeText = r => (r ? `${r.from} ~ ${r.to} (${r.count}개월)` : '없음');
    main().innerHTML = `
      <div class="filters no-print" style="margin-bottom:12px">
        <label>후보 선택<select class="input" id="intel-pick">${CANDS.map(x => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${x.name} (${x.grade})</option>`).join('')}</select></label>
        <button class="btn sm" id="intel-add" style="align-self:flex-end">비교에 추가</button>
        <a class="btn sm" href="#/explorer" style="align-self:flex-end">← 상품 탐색</a>
      </div>
      <section class="card">
        <div class="intel-head">
          <div>
            <div class="small">${c.id} · ${esc(c.category)} · ${c.tags.map(esc).join(' · ')}</div>
            <h1>${esc(c.name)}</h1>
            <p class="muted" style="margin:0">${esc(c.summary)}</p>
            <div class="meta">
              <span>평가 기간 <b>${PERIOD}</b></span>
              <span>데이터 커버리지 <b>${i.dataCoverage}%</b></span>
              <span>근거 상태 <b>${c.evidenceStatus}</b></span>
              <span>최종 갱신 <b>${c.lastUpdated}</b> ${syn}</span>
            </div>
          </div>
          <div style="text-align:center">${gradeBadge(c.grade, true)}<div class="small" style="margin-top:4px">${GRADE_MEANING[c.grade]}</div></div>
        </div>
        <div class="notice ${isNA ? 'na' : ''}" style="margin-top:12px"><b>평가 한계</b> · 등급은 평가 후보 ${CANDS.length}개 중 등급 발급 ${GRADED.length}개 안에서의 상대 우선순위입니다. 시장 가격은 매입 원가·마진이 아니며, 관심 지수는 판매량이 아닙니다.${isNA ? ' <b>이 후보는 필수 입력이 부족해 등급을 발급하지 않았습니다.</b>' : ''}</div>
      </section>
      <nav class="subnav no-print" aria-label="섹션 이동">
        <a href="#" data-jump="sec-biz">비즈니스 분석</a><a href="#" data-jump="sec-mkt">마케팅 분석</a>
        <a href="#" data-jump="sec-grade">소싱 등급 근거</a><a href="#" data-jump="sec-ai">AI 해석</a><a href="#" data-jump="sec-hist">리서치 이력·근거</a><a href="#" data-jump="sec-doc">근거 문서</a>
      </nav>

      <section class="section anchor" id="sec-biz">
        <div class="section-title"><h2>비즈니스 분석</h2><span class="small">시장 규모 ${srcTag(c.marketSrc)} · 가격 ${srcTag(c.priceSrc)}</span></div>
        <div class="grid g5">
          ${tile('최근 12개월 시장 규모', num(i.marketSizeLast12), '억원', '2025-11 ~ 2026-10')}
          ${tile('시장 성장률', pct(i.marketGrowth), '', '직전 12개월 대비')}
          ${tile('최근 3개월 평균 가격', num(i.priceLatest), '원/100g', '시장 평균 판매가')}
          ${tile('가격 전년 동기 대비', pct(i.priceChange), '', '최근 3개월')}
          ${tile('가격 변동성', pct(i.priceVolatility, false), '', '24개월 변동계수(CV)')}
        </div>
        <div class="grid g2" style="margin-top:16px">
          <div class="card chart-card"><h3>월별 시장 규모 ${syn}</h3><p class="small">억원/월 · 데이터 범위 ${rangeText(mktR)}</p><div id="ch-mkt"></div></div>
          <div class="card chart-card"><h3>시장 가격 추이 ${syn}</h3><p class="small">원/100g · 데이터 범위 ${rangeText(priceR)}${c.price.some(v => v === null) && priceR ? ' · 빈 구간은 결측' : ''}</p><div id="ch-price"></div></div>
        </div>
        <div class="card" style="margin-top:16px"><h3>시장 환경 ${syn}</h3><p>${esc(c.environment)}</p><p class="small">시장 가격은 시장 평균 판매가이며, 개별 사업자의 매입 원가나 마진으로 해석하지 않습니다.</p></div>
      </section>

      <section class="section anchor" id="sec-mkt">
        <div class="section-title"><h2>마케팅 분석</h2><span class="small">관심도 ${srcTag(c.interestSrc)}</span></div>
        <div class="grid g5">
          ${tile('최근 3개월 관심 지수', i.interestLatest, '', '상대지수 0–100')}
          ${tile('관심 증가율', pct(i.interestGrowth), '', '전년 동기 대비')}
          ${tile('모멘텀', pct(i.momentum), '', '최근 3개월 vs 직전 3개월')}
          ${tile('계절성 강도', i.seasonalityStrength ?? NA_HTML, '', '0 = 계절성 없음')}
          ${tile('관심 피크 월', i.peakMonths ? monthsKo(i.peakMonths) : NA_HTML, '', '추세 제거 계절 지수 기준')}
        </div>
        <div class="grid g2" style="margin-top:16px">
          <div class="card chart-card"><h3>소비자 관심 추이 ${syn}</h3><p class="small">상대지수 · 데이터 범위 ${rangeText(intR)} · 판매량·구매확률·점유율 아님</p><div id="ch-int"></div></div>
          <div class="card chart-card"><h3>월별 계절 지수 ${syn}</h3><p class="small">100 = 추세 대비 평균 수준</p><div id="ch-season"></div></div>
        </div>
        <div class="card" style="margin-top:16px"><h3>떠오르는 관련 키워드 ${syn}</h3><div class="kw">${c.keywords.map(k => `<span class="tag">${esc(k)}</span>`).join('')}</div><p class="small" style="margin-top:8px">예시 키워드이며 실제 검색 데이터가 아닙니다.</p></div>
      </section>

      <section class="section anchor" id="sec-grade">${gradeSection(c)}</section>
      <section class="section anchor" id="sec-ai">${aiInterpretation(c)}</section>
      <section class="section anchor" id="sec-hist">${historySection(c)}</section>
      <section class="section anchor" id="sec-doc">
        <div class="section-title"><h2>근거 문서</h2><span class="small">가상 문서 — 실제 문서가 아님</span></div>
        <div class="grid g2">${c.documents.map(d => { const x = docById[d]; return `<div class="card"><span class="tag doc">${esc(x.type)}</span><h3 style="margin-top:6px">${esc(x.title)}</h3><p class="small">${esc(x.publisher)} · ${x.date}</p><p>${esc(x.snippet)}</p></div>`; }).join('')}</div>
      </section>`;

    document.getElementById('intel-pick').addEventListener('change', e => { location.hash = '#/intel/' + e.target.value; });
    document.getElementById('intel-add').addEventListener('click', () => addToCompare(c.id));
    main().querySelectorAll('tr[data-report]').forEach(tr => tr.addEventListener('click', e => {
      if (!e.target.closest('a')) location.hash = '#/reports/' + tr.dataset.report;
    }));
    main().querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault(); document.getElementById(a.dataset.jump).scrollIntoView({ behavior: 'smooth' });
    }));
    FACharts.lineChart(document.getElementById('ch-mkt'), { labels: MONTHS, series: [{ name: '시장 규모', values: c.market, color: PAL[0] }], unit: '억원' });
    FACharts.lineChart(document.getElementById('ch-price'), { labels: MONTHS, series: [{ name: '시장 가격', values: c.price, color: PAL[0] }], unit: '원/100g' });
    FACharts.lineChart(document.getElementById('ch-int'), { labels: MONTHS, series: [{ name: '관심 지수', values: c.interest, color: PAL[0] }], unit: '' });
    const season = document.getElementById('ch-season');
    if (i.seasonalIndex) FACharts.barChart(season, { labels: Array.from({ length: 12 }, (_, k) => k + 1 + '월'), values: i.seasonalIndex.map(v => Math.round((v - 100) * 10) / 10), colors: i.seasonalIndex.map(() => PAL[0]), valueFormat: v => '지수 ' + (100 + v).toFixed(1) + ` (${v > 0 ? '+' : ''}${v})` });
    else season.innerHTML = '<p class="empty">관심 시계열이 12개월 미만이라 계절 지수를 산출하지 않았습니다.</p>';
    if (i.seasonalIndex) season.insertAdjacentHTML('beforeend', '<p class="small">막대 = 계절 지수 − 100 (기준선 0 = 평균 수준)</p>');
  }
  const tile = (label, value, unit, foot) => `<div class="stat"><div class="label">${label}</div><div class="value">${value}${unit ? `<small>${unit}</small>` : ''}</div><div class="foot">${foot}</div></div>`;

  /** Grade explanation: breakdown, supporting values, sources, periods, missing evidence. */
  function gradeSection(c) {
    const i = c.indicators;
    if (c.grade === 'N/A') {
      return `<div class="section-title"><h2>소싱 등급 근거</h2>${gradeBadge('N/A')}</div>
        <div class="card">
          <p><b>등급을 발급하지 않은 이유</b> — 필수 입력이 없거나 부족하면 임의로 채우지 않고 N/A로 둡니다 (PTS v0.3 초안 §8.3-4).</p>
          <div class="table-wrap"><table><thead><tr><th>필수 입력</th><th>상태</th><th>상세</th></tr></thead><tbody>
            ${c.naReasons.map(r => `<tr><td>${esc(r.input)}</td><td><b>${r.status}</b></td><td>${esc(r.detail)}</td></tr>`).join('')}
          </tbody></table></div>
          <h3 style="margin-top:14px">등급 발급에 필요한 추가 근거</h3>
          <ul class="limitations">${c.needs.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
        </div>`;
    }
    const rank = [...GRADED].sort((a, b) => b.compositeExample - a.compositeExample).findIndex(x => x.id === c.id) + 1;
    const rows = [
      ['시장 성장', pctText(i.marketGrowth), c.subScores.marketGrowth, c.marketSrc, '2024-11 ~ 2026-10 (12개월 합계 비교)', '반영'],
      ['소비자 관심 증가', pctText(i.interestGrowth), c.subScores.interestGrowth, c.interestSrc, '2025-08~10 vs 2026-08~10', '반영'],
      ['가격 안정성', 'CV ' + pctText(i.priceVolatility, false), c.subScores.priceVolatility, c.priceSrc, PERIOD + (c.price.some(v => v === null) ? ' (결측 2개월 제외)' : ''), '반영 (변동성 낮을수록 높음)'],
      ['데이터 커버리지', i.dataCoverage + '%', null, null, PERIOD, '적격성 조건'],
      ['계절성', `강도 ${i.seasonalityStrength} · 피크 ${monthsKo(i.peakMonths)}`, null, c.interestSrc, PERIOD, '참고 (미반영)']
    ];
    const missing = evidenceGaps(c);
    return `<div class="section-title"><h2>소싱 등급 근거</h2><span class="small">예시 점수 · 산식·가중치·임계값 미확정</span></div>
      <div class="card">
        <div class="filters" style="gap:16px;margin-bottom:12px">${gradeBadge(c.grade, true)}
          <div><b>${GRADE_MEANING[c.grade]}</b><div class="small">예시 지표 점수 평균 ${c.compositeExample} · 등급 발급 후보 ${GRADED.length}개 중 ${rank}위 (상대 순위)</div></div></div>
        <div class="table-wrap"><table><thead><tr><th>평가 지표</th><th class="num">근거 값</th><th class="num">예시 점수 (0–100)</th><th>출처</th><th>관찰 기간</th><th>등급 반영</th></tr></thead><tbody>
          ${rows.map(r => `<tr><td>${r[0]}</td><td class="num">${esc(r[1])}</td><td class="num">${r[2] === null ? '—' : r[2]}</td><td>${r[3] ? srcTag(r[3]) : '—'}</td><td class="small">${esc(r[4])}</td><td>${r[5]}</td></tr>`).join('')}
        </tbody></table></div>
        <h3 style="margin-top:14px">누락·제한된 근거</h3>
        <ul class="limitations">${missing.length ? missing.map(m => `<li>${esc(m)}</li>`).join('') : '<li>필수 입력 누락 없음</li>'}</ul>
        <h3 style="margin-top:10px">해석 한계</h3>
        <ul class="limitations">
          <li>예시 점수는 등급 발급 후보 ${GRADED.length}개 내 백분위 순위입니다. 후보 구성이 바뀌면 점수와 등급도 바뀌 수 있습니다.</li>
          <li>등급은 조사·검토 우선순위이며 판매 가능성, 수익성, 상품 성공, 매입 수량을 의미하지 않습니다.</li>
          <li>계산 정확성은 사업적 타당성을 증명하지 않습니다 (PTS v0.3 초안 §8.4).</li>
        </ul>
      </div>`;
  }

  /**
   * Research history & evidence traceability (Plan A) for one candidate:
   * which reports included it, at what rank, and which evidence those reports relied on.
   */
  function historySection(c) {
    const i = c.indicators, hist = historyFor(c.id);
    const ranks = hist.map(h => h.rank).filter(Boolean);
    const srcIds = [c.marketSrc, c.interestSrc, c.priceSrc].filter(Boolean);
    const isNA = c.grade === 'N/A';
    const trace = [
      ['시장 성장률', pctText(i.marketGrowth), c.marketSrc, i.marketGrowth === null ? '최근 12개월만 존재' : PERIOD],
      ['소비자 관심 증가율', pctText(i.interestGrowth), c.interestSrc, i.interestGrowth === null ? '2026-04 ~ 2026-10' : PERIOD],
      ['가격 변동성', pctText(i.priceVolatility, false), c.priceSrc, i.priceVolatility === null ? '없음' : PERIOD]
    ].map(([label, val, src, period]) => `<tr><td>${label}</td><td class="num">${val === '데이터 없음' ? NA_HTML : esc(val)}</td>
        <td>${src ? srcTag(src) : '<span class="tag">출처 없음</span>'}</td><td class="small">${esc(period)}</td>
        <td>${src ? esc(srcById[src].status) : '—'}</td><td class="num">${src && val !== '데이터 없음' ? hist.filter(h => h.rank).length + '건' : '—'}</td></tr>`).join('')
      + c.documents.map(d => { const x = docById[d]; return `<tr><td>문서 · ${esc(x.type)}</td><td class="num">—</td><td><span class="tag doc">${esc(x.title)}</span></td><td class="small">${x.date}</td><td>가상 문서</td><td class="num">${citedIn(c.id, r => r.docs.includes(d))}건</td></tr>`; }).join('');
    const gaps = evidenceGaps(c);
    return `<div class="section-title"><h2>리서치 이력·근거</h2><span class="small">이번 세션의 리포트 ${reports.length}건 기준 (샘플 포함)</span></div>
      <div class="grid g4">
        ${tile('리포트 등장', hist.length, '건', `전체 ${reports.length}건 중 · 순위 ${ranks.length} · N/A ${hist.length - ranks.length}`)}
        ${tile('최고 순위', ranks.length ? Math.min(...ranks) + '위' : (hist.length ? 'N/A' : '—'), '', ranks.length ? `1위 ${ranks.filter(r => r === 1).length}회` : (isNA ? '등급 미발급으로 순위 없음' : '아직 상위에 오르지 않음'))}
        ${tile('연결된 근거', srcIds.length + c.documents.length, '개', `데이터 출처 ${srcIds.length} · 문서 ${c.documents.length}`)}
        ${tile('근거 보강 필요', gaps.length, '건', gaps.length ? '아래 목록 참고' : '누락 없음')}
      </div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h3>리서치 이력</h3>
          ${hist.length ? `<div class="table-wrap"><table><thead><tr><th>생성일</th><th>질의</th><th>순위</th></tr></thead><tbody>
            ${hist.map(h => `<tr class="clickable" data-report="${h.r.id}"><td class="small">${h.r.createdAt}</td><td><a href="#/reports/${h.r.id}">${esc(h.r.query)}</a><div class="small">정렬: ${esc(h.r.orderLabel)}</div></td><td>${h.rank ? h.rank + '위' : gradeBadge('N/A')}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="empty">이 후보가 포함된 리포트가 아직 없습니다. AI 소싱에서 질의해 보세요.</p>'}
          <p class="small" style="margin-top:8px">순위는 각 질의의 정렬 기준에 따른 위치이며 소싱 등급과 다릅니다.</p></div>
        <div class="card"><h3>근거 보강 필요</h3>
          ${gaps.length ? `<ul class="limitations">${gaps.map(g => `<li>${esc(g)}</li>`).join('')}</ul>` : '<p class="small">필수 입력과 시장 리포트 근거가 모두 연결되어 있습니다.</p>'}
          ${c.needs.length ? `<h3 style="margin-top:12px">추가 확인 항목</h3><ul class="limitations">${c.needs.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}</div>
      </div>
      <div class="card" style="margin-top:16px"><h3>근거 연결 (Evidence Trace)</h3>
        <p class="small">화면과 리포트에 쓰인 수치·문서가 어느 출처와 기간에서 왔는지 보여줍니다.</p>
        <div class="table-wrap"><table><thead><tr><th>근거 항목</th><th class="num">값</th><th>출처</th><th>관찰 기간</th><th>출처 상태</th><th class="num">인용 리포트</th></tr></thead><tbody>${trace}</tbody></table></div>
      </div>`;
  }

  /** Templated "AI" interpretation built only from values already displayed above. */
  function aiInterpretation(c) {
    const i = c.indicators, find = [], why = [], concern = [];
    if (c.grade === 'N/A') {
      find.push('필수 지표가 부족해 정량 비교가 불가능합니다.');
      if (i.interestLatest !== null) find.push(`최근 3개월 관심 지수는 ${i.interestLatest}로 관찰되지만, 7개월치라 추세 판단에 한계가 있습니다.`);
    } else {
      find.push(`시장 성장률 ${pctText(i.marketGrowth)}, 관심 증가율 ${pctText(i.interestGrowth)}, 가격 변동성 ${pctText(i.priceVolatility, false)}입니다.`);
      if (i.marketGrowth >= 10) why.push(`시장 성장률(${pctText(i.marketGrowth)})이 평가 후보 중 높은 편입니다.`);
      if (i.interestGrowth >= 15) why.push(`소비자 관심이 전년 동기 대비 ${pctText(i.interestGrowth)} 증가했습니다.`);
      if (i.priceVolatility < 5) why.push(`가격 변동성(${pctText(i.priceVolatility, false)})이 낮아 가격 흐름이 안정적입니다.`);
      if (i.momentum > 5) why.push(`최근 3개월 모멘텀(${pctText(i.momentum)})이 강합니다.`);
      if (i.momentum < 0) concern.push(`최근 3개월 모멘텀이 ${pctText(i.momentum)}로 둔화했습니다. 계절 요인(피크 ${monthsKo(i.peakMonths)}) 여부 확인이 필요합니다.`);
      if (i.priceVolatility >= 8) concern.push(`가격 변동성이 ${pctText(i.priceVolatility, false)}로 높은 편입니다.`);
      if (i.marketGrowth < 3) concern.push(`시장 성장률이 ${pctText(i.marketGrowth)}로 낮습니다.`);
      if (i.seasonalityStrength >= 0.3) concern.push(`계절성이 강합니다(강도 ${i.seasonalityStrength}, 피크 ${monthsKo(i.peakMonths)}).`);
    }
    c.concerns.forEach(x => concern.push(x));
    if (!why.length) why.push(c.grade === 'N/A' ? '신규 관심이 나타나기 시작한 후보로, 근거가 확보되면 재평가할 수 있습니다.' : '두드러진 강점 지표는 없습니다. 비교 목적의 참고 후보로 검토할 수 있습니다.');
    const li = arr => arr.map(x => `<li>${esc(x)}</li>`).join('');
    return `<div class="section-title"><h2>AI 해석</h2><span class="sim-label">시뮬레이션 — 위 지표만으로 생성된 템플릿 문장</span></div>
      <div class="card grid g2">
        <div><h3>핵심 발견</h3><ul class="limitations">${li(find)}</ul></div>
        <div><h3>검토해 볼 이유</h3><ul class="limitations">${li(why)}</ul></div>
        <div><h3>잠재 우려</h3><ul class="limitations">${li(concern)}</ul></div>
        <div><h3>추가로 필요한 정보</h3><ul class="limitations">${li(c.needs)}</ul></div>
        <div style="grid-column:1/-1"><h3>다음 조사 단계 제안</h3><ul class="limitations">
          <li>같은 카테고리(${esc(c.category)}) 후보와 <a href="#/compare" data-cmp="${c.id}">비교</a>해 상대 위치를 확인합니다.</li>
          <li>근거 문서 원문과 표시·규제 요건을 확인합니다.</li>
          <li>공급 조건·매입 원가 확인과 최종 도입 결정은 MD가 직접 수행합니다. 이 해석은 구매 권고가 아닙니다.</li>
        </ul></div>
      </div>`;
  }

  /* ---------- Screen 05: Candidate Comparison ---------- */
  function screenCompare() {
    const ids = state.compare;
    const opts = CANDS.filter(c => !ids.includes(c.id));
    main().innerHTML = pageHead('후보 비교', `2–4개 후보를 같은 관찰 기간(${PERIOD})과 단위로 비교합니다.`, freshness()) + `
      <div class="card">
        <div class="filters">
          ${ids.map((id, k) => `<span class="chip" style="cursor:default"><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${PAL[k]};margin-right:6px"></i>${esc(byId[id].name)} ${gradeBadge(byId[id].grade)} <button class="btn sm" data-rm="${id}" aria-label="${esc(byId[id].name)} 제거" style="padding:0 6px;margin-left:4px">×</button></span>`).join('')}
          ${ids.length < 4 ? `<select class="input" id="cmp-add"><option value="">+ 후보 추가</option>${opts.map(c => `<option value="${c.id}">${c.name} (${c.grade})</option>`).join('')}</select>` : '<span class="small">최대 4개</span>'}
        </div>
      </div>
      <div id="cmp-body" class="section"></div>`;
    main().querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => { state.compare = ids.filter(x => x !== b.dataset.rm); screenCompare(); }));
    const add = document.getElementById('cmp-add');
    if (add) add.addEventListener('change', e => { if (e.target.value) { addToCompare(e.target.value, true); screenCompare(); } });
    const body = document.getElementById('cmp-body');
    if (ids.length < 2) {
      body.innerHTML = `<div class="notice info">비교할 후보를 2개 이상 선택하세요. <a href="#/explorer">상품 탐색</a>에서 체크하거나 위에서 추가할 수 있습니다.</div>`;
      return;
    }
    const cs = ids.map(id => byId[id]);
    const warn = [];
    cs.forEach(c => {
      if (c.grade === 'N/A') warn.push(`${c.name}: 관심 시계열 ${seriesRange(c.interest).from} 이후·가격 데이터 없음 — 증가율·변동성·계절성은 "데이터 없음"으로 표시하고 비교에서 제외합니다.`);
      else if (c.price.some(v => v === null)) warn.push(`${c.name}: 가격 2개월 결측 — 변동성은 나머지 22개월로 산출된 값입니다.`);
    });
    const row = (label, f, cls = 'num') => `<tr><th>${label}</th>${cs.map(c => `<td class="${cls}">${f(c)}</td>`).join('')}</tr>`;
    body.innerHTML = `
      ${warn.length ? `<div class="notice warn"><b>비교 시 유의</b><ul class="limitations">${warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>결측값은 0으로 채우지 않습니다.</div>` : `<div class="notice info">모든 후보가 동일 관찰 기간·단위의 데이터를 갖추고 있습니다.</div>`}
      <div class="table-wrap section"><table>
        <thead><tr><th style="width:180px">지표</th>${cs.map((c, k) => `<th><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${PAL[k]};margin-right:6px"></i><a href="#/intel/${c.id}">${esc(c.name)}</a></th>`).join('')}</tr></thead>
        <tbody>
          ${row('소싱 등급', c => gradeBadge(c.grade) + ` <span class="small">${GRADE_MEANING[c.grade]}</span>`, '')}
          ${row('카테고리', c => esc(c.category), '')}
          ${row('시장 성장률 (12개월)', c => pct(c.indicators.marketGrowth))}
          ${row('최근 12개월 시장 규모', c => num(c.indicators.marketSizeLast12, '억원'))}
          ${row('관심 증가율 (전년 동기)', c => pct(c.indicators.interestGrowth))}
          ${row('관심 모멘텀 (3개월)', c => pct(c.indicators.momentum))}
          ${row('가격 변동성 (CV)', c => pct(c.indicators.priceVolatility, false))}
          ${row('최근 3개월 평균 가격', c => num(c.indicators.priceLatest, '원/100g'))}
          ${row('계절성 강도 · 피크', c => (c.indicators.seasonalityStrength === null ? NA_HTML : `${c.indicators.seasonalityStrength} · ${monthsKo(c.indicators.peakMonths)}`))}
          ${row('데이터 커버리지', c => c.indicators.dataCoverage + '%')}
          ${row('근거 상태 · 문서', c => `${c.evidenceStatus} · ${c.documents.length}건`, '')}
          ${row('주요 한계', c => `<span class="small">${esc(c.concerns[0])}</span>`, '')}
          ${row('리포트 등장 · 최고 순위', c => { const h = historyFor(c.id), r = h.map(x => x.rank).filter(Boolean); return `${h.length}건 · ${r.length ? Math.min(...r) + '위' : (h.length ? 'N/A' : '—')}`; })}
          ${row('연결된 근거 (출처 · 문서)', c => `${[c.marketSrc, c.interestSrc, c.priceSrc].filter(Boolean).length} · ${c.documents.length}`)}
          ${row('근거 보강 필요', c => { const g = evidenceGaps(c); return g.length ? `<span class="small">${g.map(esc).join('<br>')}</span>` : '<span class="small">없음</span>'; }, '')}
        </tbody></table></div>
      ${compareHistory(cs)}
      <div class="grid g2 section">
        <div class="card chart-card"><h3>소비자 관심 추이 ${syn}</h3><p class="small">상대지수 (공통 기준) · ${PERIOD}</p><div id="cc-int"></div></div>
        <div class="card chart-card"><h3>시장 성장률 ${syn}</h3><p class="small">% · 최근 12개월 vs 직전 12개월</p><div id="cc-growth"></div></div>
        <div class="card chart-card"><h3>관심 증가율 ${syn}</h3><p class="small">% · 최근 3개월 전년 동기 대비</p><div id="cc-ig"></div></div>
        <div class="card chart-card"><h3>가격 변동성 ${syn}</h3><p class="small">% (CV) · 낮을수록 안정</p><div id="cc-vol"></div></div>
      </div>`;
    const colors = cs.map((_, k) => PAL[k]);
    const names = cs.map(c => c.name);
    FACharts.lineChart(document.getElementById('cc-int'), { labels: MONTHS, series: cs.map((c, k) => ({ name: c.name, values: c.interest, color: PAL[k] })) });
    const bar = (el, key) => FACharts.barChart(document.getElementById(el), { labels: names, values: cs.map(c => c.indicators[key]), colors, showValues: true, valueFormat: v => (v > 0 && key !== 'priceVolatility' ? '+' : '') + v + '%' });
    bar('cc-growth', 'marketGrowth'); bar('cc-ig', 'interestGrowth'); bar('cc-vol', 'priceVolatility');
  }

  /**
   * Plan A in comparison: report × candidate rank matrix.
   * Shows whether candidates keep surfacing across different research questions.
   */
  function compareHistory(cs) {
    const rel = reports.filter(r => cs.some(c => r.candidates.includes(c.id)));
    const cell = (r, c) => { const k = r.shortlist.indexOf(c.id); return k >= 0 ? `<b>${k + 1}위</b>` : r.na.includes(c.id) ? gradeBadge('N/A') : '<span class="na-text">—</span>'; };
    return `<div class="card section"><div class="section-title"><h2>리서치 이력 비교</h2><span class="small">리포트 ${reports.length}건 중 선택 후보가 포함된 ${rel.length}건 · — = 해당 리포트 shortlist에 없음</span></div>
      ${rel.length ? `<div class="table-wrap"><table><thead><tr><th>리포트 (질의)</th><th>정렬 기준</th>${cs.map((c, k) => `<th><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${PAL[k]};margin-right:6px"></i>${esc(c.name)}</th>`).join('')}</tr></thead>
      <tbody>${rel.map(r => `<tr><td><a href="#/reports/${r.id}">${esc(r.query)}</a><div class="small">${r.id} · ${r.createdAt}</div></td><td class="small">${esc(r.orderLabel)}</td>${cs.map(c => `<td>${cell(r, c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
        : '<p class="empty">선택한 후보가 포함된 리포트가 없습니다.</p>'}
      <p class="small" style="margin-top:8px">여러 질의에서 반복해서 상위에 오르는 후보는 조사 우선순위를 높일 근거가 될 수 있지만, 순위는 질의 조건에 따라 달라지며 등급과 별개입니다.</p></div>`;
  }

  /* ---------- Screen 06: Sourcing Reports ---------- */
  function screenReports(id) {
    const r = reports.find(x => x.id === id) || reports[0];
    main().innerHTML = pageHead('소싱 리포트', 'AI 소싱 결과로부터 자동 생성되는 리서치 리포트 (시뮬레이션)', '') + `
      <div class="report-layout">
        <div class="report-list no-print">
          <div class="small">리포트 ${reports.length}개 · 새 리포트는 <a href="#/ai">AI 소싱</a>에서 생성</div>
          ${reports.map(x => `<button class="report-item ${x.id === r.id ? 'active' : ''}" data-r="${x.id}"><div class="q">${esc(x.query)}</div><div class="small">${x.id} · ${x.createdAt} · ${x.sample ? '저장된 샘플' : '이번 세션 생성'}</div></button>`).join('')}
        </div>
        <div>
          <div class="report-toolbar">
            <div class="kw no-print"><span class="small" style="margin-right:4px">후보 이동:</span>${r.candidates.map(cid => `<a class="tag" href="#/intel/${cid}">${esc(byId[cid].name)} ${byId[cid].grade}</a>`).join('')}</div>
            <div class="filters actions"><button class="btn sm" id="rp-copy">텍스트 복사</button><button class="btn sm" id="rp-print">인쇄 / PDF 저장</button></div>
          </div>
          <article class="report-doc">
            <span class="sim-label">자동 생성 시뮬레이션 · 합성 데이터</span>
            <h1 style="margin-top:10px">소싱 리서치 리포트</h1>
            <div class="small">${r.id} · 생성 ${r.createdAt} · 데이터 기준월 ${D.meta.dataAsOf}</div>
            ${reportToHtml(r)}
            <p class="small" style="margin-top:24px">이 리포트는 fresh-adventure Concept Prototype이 사전 정의된 규칙과 합성 데이터로 생성한 예시입니다. 실제 시장 정보나 구매 권고가 아닙니다.</p>
          </article>
        </div>
      </div>`;
    main().querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => { location.hash = '#/reports/' + b.dataset.r; }));
    document.getElementById('rp-copy').addEventListener('click', () => copyText(reportToText(r)));
    document.getElementById('rp-print').addEventListener('click', () => window.print());
  }

  /** Clipboard API first; textarea + execCommand fallback (file:// or older browsers). */
  function copyText(text) {
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? '리포트 텍스트를 복사했습니다.' : '복사하지 못했습니다. 브라우저 권한을 확인하세요.');
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => toast('리포트 텍스트를 복사했습니다.'), fallback);
    } else fallback();
  }

  /* ---------- Screen 07: Data Sources ---------- */
  function screenSources(id) {
    const sel = srcById[id];
    const usedBy = s => CANDS.filter(c => [c.marketSrc, c.interestSrc, c.priceSrc].includes(s.id));
    main().innerHTML = pageHead('데이터 출처', '후보 데이터 출처의 메타데이터입니다. 실제 연동·이용 권한이 확인된 출처는 없습니다.', '') + `
      <div class="notice warn">아래 출처는 <b>검증 전 후보</b>입니다. 프로토타입의 모든 값은 합성 데이터이며 이 출처에서 가져오지 않았습니다. 수집·저장·가공·AI 활용 가능 여부는 DATA_FEASIBILITY 단계에서 출처별 약관으로 확인합니다.</div>
      <div class="table-wrap section"><table>
        <thead><tr><th>출처</th><th>데이터 유형</th><th>관찰 기간</th><th>갱신 주기</th><th>커버리지</th><th>상태</th><th>이용 제한</th></tr></thead>
        <tbody>${D.sources.map(s => `<tr class="clickable${sel && sel.id === s.id ? ' selected' : ''}" data-src="${s.id}"><td><b>${esc(s.name)}</b></td><td>${esc(s.dataType)}</td><td>${esc(s.period)}</td><td>${esc(s.frequency)}</td><td>${esc(s.coverage)}</td><td>${esc(s.status)}</td><td class="small">${esc(s.limitations)}</td></tr>`).join('')}</tbody>
      </table></div>
      <div id="src-detail" class="section">${sel ? `
        <div class="card"><h2>${esc(sel.name)} — 상세</h2>
          <dl class="interp"><dt>활용 지표</dt><dd>${sel.usedFor.map(esc).join(', ')}</dd><dt>상태</dt><dd>${esc(sel.status)}</dd><dt>이용 제한</dt><dd>${esc(sel.limitations)}</dd>
          <dt>참조 후보</dt><dd>${usedBy(sel).map(c => `<a class="tag" href="#/intel/${c.id}">${esc(c.name)}</a>`).join(' ') || '데이터 지표 참조 없음 (문서 근거용)'}</dd></dl>
        </div>` : '<p class="small">행을 클릭하면 이 출처를 참조하는 후보와 지표를 볼 수 있습니다.</p>'}</div>
      <div class="section"><div class="section-title"><h2>근거 문서 목록</h2><span class="small">모두 가상 문서</span></div>
        <div class="table-wrap"><table><thead><tr><th>문서</th><th>유형</th><th>발행처</th><th>일자</th><th>관련 후보</th></tr></thead><tbody>
          ${D.documents.map(d => `<tr><td>${esc(d.title)}<div class="small">${esc(d.snippet)}</div></td><td>${esc(d.type)}</td><td class="small">${esc(d.publisher)}</td><td>${d.date}</td><td>${d.candidates.map(cid => `<a class="tag" href="#/intel/${cid}">${esc(byId[cid].name)}</a>`).join(' ')}</td></tr>`).join('')}
        </tbody></table></div></div>`;
    main().querySelectorAll('[data-src]').forEach(tr => tr.addEventListener('click', () => { location.hash = '#/sources/' + tr.dataset.src; }));
  }

  /* ---------- Help ---------- */
  function screenHelp() {
    main().innerHTML = pageHead('안내', '프로토타입 사용 방법과 해석 기준', '') + `
      <div class="card"><h2>이 프로토타입은</h2><ul class="limitations">
        <li><b>Concept Prototype — Synthetic Data Only.</b> 팀 논의·컨셉 검증용이며 승인된 PRD나 MVP가 아닙니다. 개념 근거는 PTS v0.3 초안(미승인)입니다.</li>
        <li>AI 응답은 사전 정의된 규칙으로 만든 시뮬레이션입니다. LLM·RAG·외부 API는 연결되어 있지 않습니다.</li>
        <li>후보 상품·카테고리는 예시이며, 최종 MVP 카테고리나 실제 소싱 추천이 아닙니다.</li></ul></div>
      <div class="card"><h2>소싱 등급</h2>
        <div class="table-wrap"><table><thead><tr><th>등급</th><th>의미</th></tr></thead><tbody>${GRADES.map(g => `<tr><td>${gradeBadge(g)}</td><td>${GRADE_MEANING[g]}</td></tr>`).join('')}</tbody></table></div>
        <p style="margin-top:10px">등급은 같은 데이터 조건에서 평가된 후보들 사이의 <b>상대적 조사·검토 우선순위</b>입니다. 판매 가능성, 기대 수익성, 상품 성공 보장, 최적 매입 수량, 사업 타당성 판정이 아닙니다. 지표 구성·가중치·임계값은 분석 명세에서 확정될 예정입니다.</p></div>
      <div class="card"><h2>지표 해석 한계</h2><ul class="limitations">
        <li>관심 지수는 상대지수이며 판매량·구매·전환·점유율이 아닙니다.</li>
        <li>시장 가격은 사업자의 매입 원가나 마진이 아닙니다.</li>
        <li>단일 플랫폼 데이터는 전체 시장을 대표하지 않을 수 있습니다.</li>
        <li>결측값은 0으로 채우지 않고 "데이터 없음"으로 표시합니다.</li></ul></div>
      <div class="card"><h2>AI 소싱에서 지원하는 요청</h2><ul class="limitations">
        <li>조건: 소비자 관심 증가 · 시장 성장 · 가격 안정성 · 계절성(향후 3개월)</li>
        <li>카테고리: ${CATEGORIES.join(', ')} / 속성: 건강, 고단백, 저당, 가공식품, 대체유, 과일</li>
        <li>범위 밖: 발주·주문, 매출·판매량 예측, 매입 수량·재고, 마진·원가, 공급사 협상, 광고 집행, 최종 도입 결정</li></ul></div>`;
  }

  /* ===================================================================
   * 6. Router & boot
   * =================================================================== */
  function route() {
    clearTimers();
    window.FACharts.hideTip();
    document.getElementById('toast').classList.remove('show');
    const h = location.hash.replace(/^#\/?/, '') || 'ai';
    const [page, arg] = h.split('/');
    const nav = page === 'intel' ? 'intel' : page;
    document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === nav));
    const screens = {
      ai: screenAI, explorer: screenExplorer, intel: () => screenIntel(arg),
      compare: screenCompare, reports: () => screenReports(arg), sources: () => screenSources(arg), help: screenHelp
    };
    (screens[page] || screenAI)();
    document.title = 'fresh-adventure — ' + ((document.querySelector('[data-nav].active') || {}).textContent || 'Prototype') + ' (Concept Prototype)';
    window.scrollTo(0, 0);
    main().focus({ preventScroll: true });
  }

  // "비교" links inside AI interpretation preselect the current candidate.
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-cmp]');
    if (a) addToCompare(a.dataset.cmp, true);
  });

  document.getElementById('asof').textContent = D.meta.dataAsOf;
  document.getElementById('period').textContent = PERIOD;
  window.addEventListener('hashchange', route);
  route();

  // Read-only hook for automated validation (no mutation of data).
  window.FA_PROTOTYPE = { interpret, runSourcing, reports, byId };
})();
