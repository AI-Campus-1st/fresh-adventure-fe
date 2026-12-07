/**
 * fresh-adventure — Concept Prototype v2 (12/7 decisions): application logic.
 *
 * Screens (hash routes, letters/digits/hyphens only):
 *   #ai                  AI 소싱 — 이번 주 AI 요약 블록, 키워드 3개 + 질문창, 예상 질문
 *   #brief               브리핑 상세 — 신호별 카드 (고정 순서)
 *   #evidence-<signal>   근거 보기 — 신호 하나를 크게, 위쪽 가로 탭, 탭에 맞춘 예상 질문
 *   #item-<id>           품목 상세 (상품 인텔리전스 화면, 메뉴 없이 품목 링크로만 들어옴)
 *   #chat-<cid>          대화 — 그 대화의 리포트 목록
 *   #report-<cid>-<rid>  리포트 — 질문 → 탐험 중 → 고정 9개 섹션 초안
 *   #history             대화 기록 전체 보기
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
  const UPCOMING = [12, 1, 2];
  const PAL = window.FACharts.PALETTE;

  /* ================================================================
   * 2. Formatting
   * ================================================================ */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const NA = '<span class="na-text">값 없음</span>';
  const pctText = v => (v === null || v === undefined ? '값 없음' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%');
  const pct = v => (v === null || v === undefined ? NA : `<span class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${pctText(v)}</span>`);
  const won = v => (v === null || v === undefined ? NA : v.toLocaleString('ko-KR') + '원/kg');
  const gradeBadge = (g, lg) => `<span class="grade grade-${g === 'N/A' ? 'NA' : g}${lg ? ' lg' : ''}" title="소싱 등급 ${g}: ${GRADE_MEANING[g]}">${g}</span>`;
  const range = arr => (!arr || !arr.length ? '연중' : arr[0] + '~' + arr[arr.length - 1] + '월');
  const itemLink = it => `<a class="item-link" href="#item-${it.id}">${esc(it.name)} ›</a>`;
  const names = list => list.map(i => i.name).join(', ');
  const syn = '<span class="synthetic-tag">합성</span>';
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
  /** Months until the item's next start (preparation month or first peak month). */
  const soonest = it => {
    const starts = it.prep.concat(it.peak.length ? [it.peak[0]] : []);
    return starts.length ? Math.min.apply(null, starts.map(monthsUntil)) : 12;
  };
  /** Korean particle by final consonant: josa('감자','이','가') → '가'. */
  const josa = (word, withF, withoutF) => {
    const c = String(word).charCodeAt(String(word).length - 1);
    return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0 ? withF : withoutF;
  };

  function seasonBand(it) {
    const cells = [];
    for (let m = 1; m <= 12; m++) {
      const cls = it.peak.includes(m) ? 'peak' : it.prep.includes(m) ? 'prep' : '';
      cells.push(`<i class="sb ${cls}" title="${m}월${cls === 'peak' ? ' 성수기' : cls === 'prep' ? ' 준비 시작' : ''}"></i>`);
    }
    return `<span class="season-band" role="img" aria-label="${esc(it.name)} 성수기 ${range(it.peak)}">${cells.join('')}</span>`;
  }
  const seasonHead = () => `<span class="season-band head" aria-hidden="true">${[1,2,3,4,5,6,7,8,9,10,11,12].map(m => `<i>${m}</i>`).join('')}</span>`;
  const seasonLegend = '<span class="small legend-row"><i class="sb prep"></i>준비 시작 <i class="sb peak"></i>성수기</span>';

  /* ================================================================
   * 3. Briefing signals (display rules over the synthetic data)
   *    Only 성장·관심 동반 상승 follows the approved rule (MARKETING_ANALYTICS v0.4 §5.1).
   *    The other three use demo definitions so every state can be shown.
   * ================================================================ */
  function buildSignals() {
    const growthJudge = ITEMS.filter(i => i.marketGrowth === null);
    const growth = ITEMS.filter(i => i.marketGrowth !== null && i.marketGrowth > 0 && i.relInterest > 0)
      .sort((a, b) => b.relInterest - a.relInterest).slice(0, 3);
    const season = ITEMS.filter(i => i.peak.length && (UPCOMING.includes(i.peak[0]) || i.prep.some(m => UPCOMING.includes(m))))
      .sort((a, b) => soonest(a) - soonest(b)).slice(0, 3);
    const gaps = ITEMS.filter(i => i.grade === 'N/A' || i.priceGap);
    const boundary = growth.find(isBoundary);
    return [
      { id: 'surge', title: '관심 급상승', demo: true,
        desc: '예년 같은 시기보다 관심이 크게 높은 품목',
        basis: '관심: 예년 같은 주 대비 크게 높음 (계절 효과 제거, 시연용 예시 기준)',
        items: [], judge: [], questions: [] },
      { id: 'season', title: '다가오는 시즌', demo: true,
        desc: '앞으로 3개월(12~2월) 안에 준비나 성수기가 시작되는 품목',
        basis: '성수기·준비 시작 월 (과거 2년 패턴, 시연용 예시 기준)',
        items: season, judge: [],
        row: i => `준비 ${range(i.prep)} · 성수기 ${range(i.peak)}`,
        questions: [`다가오는 시즌 품목(${names(season)})의 준비 시기를 비교해 줘`, `${season[0] ? season[0].name : ''} 성수기 전에 확인할 점을 정리해 줘`] },
      { id: 'growth', title: '성장·관심 동반 상승',
        desc: '시장도 커지고, 관심도 다른 품목보다 높은 품목',
        basis: '시장 최근 12개월 · 관심 최근 3개월(8~10월)',
        items: growth, judge: growthJudge,
        row: i => `시장 ${pctText(i.marketGrowth)} · 관심 다른 품목 대비 ${pctText(i.relInterest)}`,
        questions: [`이번 주 '성장·관심 동반 상승' 품목(${names(growth)})의 근거를 비교해 줘`]
          .concat(boundary ? [`${boundary.name}${josa(boundary.name, '이', '가')} 경계 품목인 이유를 알려 줘`] : [])
          .concat([`${names(growth)}의 성수기는 언제야?`]) },
      { id: 'gaps', title: '근거 보강 필요', demo: true,
        desc: '값이 비어 있거나 결측이 있어 판단 전에 확인이 필요한 품목',
        basis: '필수 값 없음 또는 가격 결측 (시연용 예시 기준)',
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
  const SUMMARY = `${dotNames(gNames)}${josa(gNames[gNames.length - 1].name, '이', '가')} 시장과 관심이 함께 오르는 신호예요. ${dotNames(sNames)}${josa(sNames[sNames.length - 1].name, '은', '는')} 준비 시기가 다가와요.`;
  const SUGGESTED = ['봄에 새로 들여올 만한 과일 뭐 있어?', '마늘이랑 양파 비교해 줘', '가격이 안정적인 채소 후보 찾아줘', '감귤은 언제 준비해야 해?'];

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
      let pool = ITEMS.filter(i => (!group || i.group === group) && (!months || i.peak.some(m => months.includes(m))));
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
    return { type, ids: ids.filter(id => !na.includes(id)), na, group, months, monthLabel, simulation, note, label, oos: oos.length ? oos : null, boundaryAsk: /경계/.test(t) };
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

  /** Build the fixed 9-section report (HTML) from a run. charts[] collects charts to draw after insert. */
  function reportSections(r, charts) {
    const run = r.run;
    if (run.oos) {
      return `<div class="notice warn"><b>이 요청은 서비스 범위 밖이에요: ${esc(run.oos.join(', '))}</b><br>
        fresh-adventure는 시장조사와 검토 근거를 정리해요. 발주·판매량 예측·최종 도입 결정은 MD와 조직이 해요.
        대신 "○○ 근거를 비교해 줘", "○○ 성수기는 언제야?"처럼 물어보면 근거를 정리해 드려요.</div>`;
    }
    const list = run.ids.map(id => byId[id]);
    const naList = run.na.map(id => byId[id]);
    const all = list.concat(naList);
    const ev = it => `<a class="ev" href="#" data-ev="row-${r.id}-${it.id}">근거 ${all.indexOf(it) + 1}</a>`;
    const top = list[0];
    const boundary = list.filter(isBoundary);
    const SECS = [];

    SECS.push(['요약', `
      <p>${esc(TYPE_LABEL[run.type])} 기준으로 ${all.length}개 품목을 정리했어요: ${esc(names(all)) || '해당 품목 없음'}.</p>
      ${top ? `<p>${esc(top.name)}은(는) 소싱 등급 ${top.grade}(${GRADE_MEANING[top.grade]})이고, 시장 성장 ${pctText(top.marketGrowth)}, 관심은 다른 품목 대비 ${pctText(top.relInterest)}예요 ${ev(top)}</p>` : ''}
      ${naList.length ? `<p>${esc(names(naList))}은(는) 필요한 값이 비어 있어 등급을 내지 않았어요(N/A) ${ev(naList[0])}</p>` : ''}
      ${run.simulation ? '<p class="notice info">마진·손익은 서비스가 예측하지 않아요. 판매가·매입가·판매량 가정을 넣으면 도입 시뮬레이션에서 계산할 수 있어요(9번 참고).</p>' : ''}
      <p class="small">검토 신호이며 구매 추천이 아니에요. 최종 판단은 MD가 해요.</p>`]);

    const mentioned = r.mentionOf ? findReport(r.cid, r.mentionOf) : null;
    SECS.push(['사용자 요청', `<dl class="interp">
      <dt>질문</dt><dd>“${esc(r.question)}”</dd>
      ${r.mentionOf ? `<dt>이어받은 리포트</dt><dd>${mentioned ? '@' + esc(reportName(mentioned, true)) : '@리포트 ' + esc(r.mentionNo) + '(삭제됨)'}</dd>` : ''}
      <dt>이렇게 이해했어요</dt><dd>${esc(run.label)}</dd>
      <dt>관찰 기간</dt><dd>시장 ${esc(D.meta.marketPeriod)} · 관심 ${esc(D.meta.interestPeriod)}</dd></dl>`]);

    SECS.push(['후보 shortlist', `<div class="table-wrap"><table>
      <thead><tr><th>품목</th><th>분류</th><th>소싱 등급</th><th class="num">시장 성장</th><th class="num">관심 (다른 품목 대비)</th><th class="num">가격 변동성</th><th>성수기</th></tr></thead>
      <tbody>${all.map(it => `<tr id="row-${r.id}-${it.id}"><td>${itemLink(it)}</td><td>${it.group}</td><td>${gradeBadge(it.grade)}</td><td class="num">${pct(it.marketGrowth)}</td><td class="num">${pct(it.relInterest)}</td><td class="num">${it.volatility.toFixed(1)}%</td><td>${range(it.peak)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">조건에 맞는 품목이 없어요</td></tr>'}</tbody>
      </table></div>`]);

    const chartId = 'chart-' + r.id;
    if (list.length) charts.push({ id: chartId, items: list });
    SECS.push(['비즈니스 분석', `<ul>${list.map(it => `<li>${esc(it.name)}: 시장 성장 ${pctText(it.marketGrowth)} (최근 12개월), 최근 가격 ${won(it.priceLatest)}, 가격 변동성 ${it.volatility.toFixed(1)}% ${ev(it)}${it.priceGap ? ` · <span class="neg">${esc(it.priceGap)}</span>` : ''}</li>`).join('')}</ul>
      ${list.length ? `<div class="card chart-card"><div class="small">월별 시장 가격 (원/kg, 24개월) ${syn}</div><div class="chart" id="${chartId}"></div></div>` : ''}
      <p class="small">시장 가격은 시장 평균 판매가이며 매입 원가나 마진이 아니에요.</p>`]);

    SECS.push(['마케팅 분석', `<ul>${all.map(it => `<li>${esc(it.name)}: 관심 다른 품목 대비 ${pctText(it.relInterest)} (작년 대비 원래 값 ${pctText(it.yoyInterest)}) ${ev(it)}</li>`).join('')}</ul>
      <div class="season-table">${seasonHead()}${all.map(it => `<div class="season-row"><span>${esc(it.name)}</span>${seasonBand(it)}</div>`).join('')}${seasonLegend}</div>
      <p class="small">16개 품목 모두 작년보다 클릭이 줄어 원래 값은 모두 마이너스예요(중앙값 ${pctText(D.meta.interestMedianYoY)}). 네이버 쇼핑 이용 방식 변화 영향으로 보여, 다른 품목과 비교한 값으로 판단해요. 관심 지수는 판매량이 아니에요.</p>`]);

    SECS.push(['소싱 등급 설명', `<ul>${list.map(it => `<li>${esc(it.name)} — ${it.grade}: ${GRADE_MEANING[it.grade]}</li>`).join('')}${naList.map(it => `<li>${esc(it.name)} — N/A: ${esc(it.naReason)}</li>`).join('')}</ul>
      <p class="small">등급은 데이터에 저장된 값을 그대로 읽어요. AI는 등급을 만들거나 바꾸지 않아요. (프로토타입 예시 등급)</p>`]);

    SECS.push(['근거 자료·출처', `<ul>
      <li>시장 성장률 — BS01 시장 지표, ${esc(D.meta.marketPeriod)} ${syn}</li>
      <li>관심 증가율 — MK01 (NAVER 데이터랩 쇼핑인사이트 파생 지표), ${esc(D.meta.interestPeriod)} ${syn}</li>
      <li>시장 가격 — KAMIS 가격 정보, 24개월 ${syn}</li></ul>
      <p class="small">이 프로토타입의 모든 값은 합성(가상) 값이에요.</p>`]);

    SECS.push(['리스크·한계', `<ul>${all.map(it => it.concerns.length ? `<li>${esc(it.name)}: ${esc(it.concerns.join('; '))}</li>` : '').join('')}
      ${boundary.map(it => `<li>${esc(it.name)}: 경계 품목 — 값이 0에 가까워 다음 계산에서 바뀔 수 있어요</li>`).join('')}
      <li>관심 지수는 판매량·구매 확률·점유율이 아니에요.</li>
      <li>시장 가격 ≠ 매입 원가예요.</li></ul>`]);

    SECS.push(['추가 조사 권장', `<ul>${all.map(it => `<li>${esc(it.name)}: ${esc(it.needs.join(', '))}</li>`).join('')}
      ${run.simulation ? '<li>마진·손익분기: 상품 인텔리전스의 도입 시뮬레이션에서 판매가·매입가·판매량 가정을 넣어 계산해 보세요.</li>' : ''}
      <li>공급 조건·매입 원가·물류 확인은 서비스 범위 밖이며 MD가 직접 해요.</li></ul>`]);

    return SECS.map(([title, body], k) => `<section class="rsec"><h2>${k + 1}. ${title}</h2>${body}</section>`).join('');
  }

  /* ================================================================
   * 5. Conversations (대화 기록)
   * ================================================================ */
  const STORE = 'fa-proto-v2-convs';
  const S = { convs: [], seq: 1, ghost: null, mention: null, draft: '', menuFor: null };
  const STEPS = ['질문 해석', '지표 조회', '문서 검색', '근거 정리'];
  const STEP_MS = 900;

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ convs: S.convs, seq: S.seq })); } catch (e) { /* storage unavailable: keep in memory */ }
  }
  function load() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (v && Array.isArray(v.convs)) { S.convs = v.convs; S.seq = v.seq || 1; return true; }
    } catch (e) { /* ignore */ }
    return false;
  }
  const newId = p => p + (S.seq++);
  const findConv = cid => S.convs.find(c => c.id === cid);
  const findReport = (cid, rid) => { const c = findConv(cid); return c ? c.reports.find(r => r.id === rid) : null; };
  const reportName = (r, short) => `${r.draft ? '[초안] ' : ''}리포트 ${r.no}${short ? '' : ' · ' + r.subtitle}`;

  function addReport(conv, question, mentionOf, when, opts = {}) {
    const base = mentionOf ? findReport(conv.id, mentionOf) : null;
    const run = interpret(question, base ? base.run : null);
    const r = {
      id: newId('r'), cid: conv.id, no: conv.nextNo++, question, mentionOf: mentionOf || null,
      mentionNo: base ? base.no : null, run, subtitle: subtitleFor(run),
      status: opts.done ? 'done' : 'running', draft: opts.generated ? false : true,
      createdAt: when || stamp(new Date()), startedAt: Date.now()
    };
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
      if (r.status !== 'running') return;
      if (Date.now() - r.startedAt >= STEPS.length * STEP_MS) { r.status = 'done'; changed = true; }
    }));
    const cur = parseRoute();
    if (changed) { save(); renderSidebar(); if (cur.name === 'report') render(); return; }
    if (cur.name === 'report') {
      const r = findReport(cur.cid, cur.rid);
      if (r && r.status === 'running') updateSteps(r);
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
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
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

  function confirmDeleteReport(cid, rid) {
    const conv = findConv(cid), r = findReport(cid, rid);
    if (!r) return;
    const followers = conv.reports.filter(x => x.mentionOf === rid);
    const draftFollowers = followers.filter(x => x.draft);
    const warn = [];
    if (draftFollowers.length) warn.push(`이 리포트를 이어받은 초안이 ${draftFollowers.length}개 있어요. 삭제하면 그 초안이 어떤 리포트에서 시작했는지 볼 수 없어요.`);
    if (r.draft && followers.length) warn.push(`이 초안을 이어받은 리포트가 ${followers.length}개 있어요. 삭제하면 그 리포트가 어떤 초안에서 시작했는지 볼 수 없어요.`);
    if (conv.reports.length === 1) warn.push('이 대화의 마지막 리포트라 대화도 함께 삭제돼요.');
    if (r.status === 'running') warn.push('만드는 중인 리포트예요. 생성을 멈추고 삭제해요.');
    openModal({
      title: `'${esc(reportName(r, true))}'을(를) 삭제할까요?`,
      body: `${warn.map(w => `<p class="warn-line">⚠ ${esc(w)}</p>`).join('')}<p>삭제하면 되돌릴 수 없어요.</p>`,
      actions: [{ label: '취소' }, { label: '삭제', kind: 'danger', fn: () => {
        const cur = parseRoute();
        const convGone = conv.reports.length === 1;
        deleteReport(cid, rid);
        toast('리포트를 삭제했어요.');
        if (cur.name === 'report' && cur.rid === rid) location.hash = convGone ? '#history' : '#chat-' + cid;
        else render();
      } }]
    });
  }
  function confirmDeleteConv(cid) {
    const conv = findConv(cid);
    if (!conv) return;
    openModal({
      title: `'${esc(conv.title)}' 대화를 삭제할까요?`,
      body: `<p>리포트 ${conv.reports.length}개가 함께 삭제되고 되돌릴 수 없어요.</p>`,
      actions: [{ label: '취소' }, { label: '대화 삭제', kind: 'danger', fn: () => {
        deleteConv(cid);
        toast('대화를 삭제했어요.');
        const cur = parseRoute();
        if (cur.cid === cid) location.hash = '#history'; else render();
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
  function reportMenu(cid, rid) {
    const r = findReport(cid, rid);
    if (!r) return;
    openModal({
      title: esc(reportName(r)),
      body: '<p class="small">이 리포트로 할 수 있는 일</p>',
      actions: [
        { label: '닫기' },
        { label: '부제 바꾸기', fn: () => { setTimeout(() => renameModal('리포트 부제 바꾸기', r.subtitle, v => { r.subtitle = v; }), 0); } },
        { label: '삭제', kind: 'danger', fn: () => { setTimeout(() => confirmDeleteReport(cid, rid), 0); } }
      ]
    });
  }

  /* ================================================================
   * 7. Sidebar
   * ================================================================ */
  function renderSidebar() {
    const cur = parseRoute();
    const convs = [...S.convs].sort((a, b) => b.updatedTs - a.updatedTs);
    const recent = convs.slice(0, 5);
    const aiActive = ['ai', 'brief', 'evidence', 'item'].includes(cur.name);
    const list = recent.map(c => {
      const open = cur.cid === c.id;
      const reps = [...c.reports].sort((a, b) => b.no - a.no);
      const shown = reps.slice(0, 5);
      return `<li class="conv ${open ? 'open' : ''}">
        <a class="conv-link ${cur.name === 'chat' && open ? 'active' : ''}" href="#chat-${c.id}"><span class="caret" aria-hidden="true">${open ? '▾' : '▸'}</span><span class="conv-title">${esc(c.title)}</span><span class="conv-date">${esc(dayOf(c.updatedAt))}</span></a>
        ${open ? `<ul class="rep-list">${shown.map(r => `<li class="rep ${cur.rid === r.id ? 'active' : ''}">
            <a href="#report-${c.id}-${r.id}">${r.status === 'running' ? '<span class="spin" aria-label="만드는 중"></span>' : ''}<span>${esc(reportName(r))}</span></a>
            <button type="button" class="rep-more" data-menu="${c.id}|${r.id}" aria-label="${esc(reportName(r, true))} 메뉴">⋯</button></li>`).join('')}
          ${reps.length > 5 ? `<li class="rep more"><a href="#chat-${c.id}">리포트 ${reps.length - 5}개 더 ›</a></li>` : ''}</ul>` : ''}
      </li>`;
    }).join('');
    document.getElementById('sidebar').innerHTML = `
      <a class="brand" href="#ai"><span class="brand-mark" aria-hidden="true">fa</span><span><b>fresh-adventure</b><small>Intelligent Sourcing</small></span></a>
      <nav class="nav" aria-label="주 메뉴">
        <a href="#ai" class="${aiActive ? 'active' : ''}">AI 소싱</a>
        <a href="#history" class="conv-mobile ${cur.name === 'history' ? 'active' : ''}">대화 기록</a>
      </nav>
      <div class="conv-section">
        <div class="conv-head">대화 기록</div>
        ${recent.length ? `<ul class="conv-list">${list}</ul>` : '<p class="small conv-empty">AI 소싱에서 질문하면 여기에 기록돼요.</p>'}
        <a class="conv-all ${cur.name === 'history' ? 'active' : ''}" href="#history">전체 보기 ›</a>
      </div>
      <nav class="nav nav-sub" aria-label="보조 메뉴"><a href="#help" class="${cur.name === 'help' ? 'active' : ''}">안내</a></nav>
      <div class="sidebar-foot"><div>데이터 기준월 <b>${D.meta.dataAsOf}</b> ${syn}</div></div>`;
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
    main().innerHTML = `
      <section class="hero card">
        <a class="summary-block" href="#brief">
          <span class="sb-label">이번 주 AI 요약 · ${esc(D.meta.briefingWeek)}</span>
          <span class="sb-text">${esc(SUMMARY)}</span>
          <span class="sb-more">상세 보기 ›</span>
        </a>
        <div class="ask" id="ask">
          <div class="kw-row"><span class="small">이번 주 키워드</span>${KEYWORDS.map(it => `<a class="kw-btn" href="#item-${it.id}">${esc(it.name)}</a>`).join('')}</div>
          ${m ? `<div class="mention-row"><span class="mention-chip">@${esc(reportName(m, true))}<button type="button" id="mention-x" aria-label="멘션 지우기">×</button></span><span class="small">${esc(findConv(S.mention.cid).title)} 대화에 이어서 리포트를 만들어요</span></div>` : ''}
          <div class="ask-field">
            <label for="q" class="sr-only">질문</label>
            <textarea id="q" rows="2" placeholder="${S.ghost ? '' : '무엇을 찾고 있나요? 예: 봄에 새로 들여올 만한 과일 뭐 있어?'}">${esc(S.draft)}</textarea>
            <button type="button" class="ghost" id="ghost" ${S.ghost && !S.draft ? '' : 'hidden'}>${esc(S.ghost || '')}</button>
          </div>
          ${S.ghost && S.draft ? `<div class="suggest-line"><button type="button" id="suggest-fill">제안: ${esc(S.ghost)}</button><span class="small">Tab 또는 눌러서 바꾸기</span><button type="button" class="link-x" id="suggest-x" aria-label="제안 닫기">×</button></div>` : ''}
          <div class="ask-row">
            <span class="small">${S.ghost ? 'Tab 또는 눌러서 채우기 · 보내야 실행돼요' : (m ? '멘션을 지우면 새 대화로 시작해요' : '보내면 대화 기록에 새 대화가 생겨요')}</span>
            <button type="button" class="btn primary" id="send">보내기</button>
          </div>
        </div>
        <div class="suggested"><span class="small">예상 질문</span><div class="chips">${SUGGESTED.map(q => `<button type="button" class="chip" data-fill="${esc(q)}">${esc(q)}</button>`).join('')}</div></div>
      </section>
      <p class="small hero-note">브리핑·AI 요약·키워드는 검토 신호이며 구매 추천이 아니에요. ${syn}</p>`;

    const q = document.getElementById('q');
    const ghost = document.getElementById('ghost');
    const fill = () => {
      const doFill = () => { S.draft = S.ghost; S.ghost = null; render(); const t = document.getElementById('q'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); };
      if (S.mention) {
        openModal({ title: '멘션을 지우고 새 대화로 시작할까요?', body: '<p>신호 질문은 새 주제라서 새 대화로 시작하는 게 좋아요.</p>',
          actions: [{ label: '취소' }, { label: '새 대화로 시작', kind: 'primary', fn: () => { S.mention = null; setTimeout(doFill, 0); } }] });
      } else doFill();
    };
    q.addEventListener('input', () => {
      S.draft = q.value;
      if (S.ghost && ghost && !ghost.hidden && q.value) { S.ghost = null; ghost.hidden = true; q.placeholder = '무엇을 찾고 있나요?'; }
    });
    q.addEventListener('keydown', e => {
      if (e.key === 'Tab' && !e.shiftKey && S.ghost) { e.preventDefault(); fill(); }
      else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    ghost && ghost.addEventListener('click', fill);
    const sf = document.getElementById('suggest-fill'); sf && sf.addEventListener('click', fill);
    const sx = document.getElementById('suggest-x'); sx && sx.addEventListener('click', () => { S.ghost = null; render(); });
    const mx = document.getElementById('mention-x'); mx && mx.addEventListener('click', () => { S.mention = null; render(); document.getElementById('q').focus(); });
    document.getElementById('send').addEventListener('click', send);
    main().querySelectorAll('[data-fill]').forEach(b => b.addEventListener('click', () => { S.draft = b.dataset.fill; S.ghost = null; render(); document.getElementById('q').focus(); }));
    if (S.flash) { document.getElementById('ask').classList.add('flash'); S.flash = false; q.focus(); }
  }

  function send() {
    const text = (S.draft || '').trim();
    if (!text) { toast(S.ghost ? 'Tab을 눌러 제안을 채운 뒤 보내 주세요.' : '질문을 입력해 주세요.'); return; }
    let conv, r;
    if (S.mention && findReport(S.mention.cid, S.mention.rid)) {
      conv = findConv(S.mention.cid);
      const m = findReport(conv.id, S.mention.rid);
      r = addReport(conv, `@${reportName(m, true)} ${text}`, m.id);
    } else {
      ({ conv, r } = newConversation(text));
    }
    S.draft = ''; S.ghost = null; S.mention = null;
    save();
    location.hash = `#report-${conv.id}-${r.id}`;
  }

  /** Go to AI 소싱 with a faint suggested question (Tab fills it). */
  function suggestQuestion(text) {
    S.ghost = text;
    S.flash = true;
    if (location.hash === '#ai') render(); else location.hash = '#ai';
  }

  /* ---- 브리핑 상세 ---- */
  function signalCard(sg) {
    if (!sg.items.length && !sg.judge.length) {
      return `<article class="card brief-card sig-${sg.id} collapsed"><h3>${esc(sg.title)} <span class="small">· 이번 주 해당 품목이 없어요</span></h3>
        <a class="small basis-link" href="#evidence-${sg.id}">기준 ⓘ</a></article>`;
    }
    return `<article class="card brief-card sig-${sg.id}">
      <h3>${esc(sg.title)}${sg.demo ? ' <span class="demo-tag">시연용 기준</span>' : ''}</h3>
      <p class="sig-desc">${esc(sg.desc)}</p>
      <p class="small">기준: ${esc(sg.basis)}</p>
      <ul class="sig-rows">${sg.items.map(it => `<li>${itemLink(it)}<span class="sig-val">${esc(sg.row(it))}</span></li>`).join('')}</ul>
      <div class="sig-foot">
        <a class="btn sm" href="#evidence-${sg.id}">근거 보기</a>
        ${sg.judge.length ? `<span class="small">판단 불가 ${sg.judge.length}개 포함</span>` : ''}
        ${sg.questions.length ? `<button type="button" class="btn sm primary-soft" data-ask="${esc(sg.questions[0])}">이 신호로 질문하기</button>` : ''}
      </div></article>`;
  }
  function screenBrief() {
    main().innerHTML = `
      <div class="page-head"><div><a class="back" href="#ai">‹ AI 소싱으로</a><h1>브리핑 상세</h1>
        <div class="sub">${esc(D.meta.briefingWeek)} 기준 · 검토 신호이며 구매 추천이 아니에요 ${syn}</div></div></div>
      <div class="grid g2 sig-grid" id="briefing">${SIGNALS.map(signalCard).join('')}</div>
      <p class="small" style="margin-top:12px">순서는 고정이에요: 관심 급상승 → 다가오는 시즌 → 성장·관심 동반 상승 → 근거 보강 필요. 동반 상승 외 신호의 기준은 시연용 예시예요.</p>`;
    bindAsk();
  }

  /* ---- 근거 보기 ---- */
  function evidenceBody(sg) {
    const head = `<h2 class="ev-title">${esc(sg.title)}</h2><p class="sig-desc">${esc(sg.desc)}</p>`;
    if (!sg.items.length && !sg.judge.length) {
      return `${head}<p class="small">기준: ${esc(sg.basis)}</p><div class="notice na">이번 주 해당 품목이 없어요. 이번 주에는 기준을 넘는 갑작스러운 관심 변화가 없다는 뜻이에요.</div>`;
    }
    let table = '', notes = '';
    if (sg.id === 'growth') {
      table = `<div class="table-wrap"><table><thead><tr><th>품목</th><th class="num">시장 성장</th><th class="num">관심 (다른 품목 대비)</th><th class="num">관심 (작년 대비, 원래 값)</th><th>비고</th></tr></thead><tbody>
        ${sg.items.map(it => `<tr><td>${itemLink(it)}</td><td class="num">${pct(it.marketGrowth)}</td><td class="num">${pct(it.relInterest)}</td><td class="num">${pct(it.yoyInterest)}</td><td>${isBoundary(it) ? '<span class="boundary" title="값이 0에 가까워 다음 계산에서 바뀔 수 있어요">경계 품목 ⓘ</span>' : ''}</td></tr>`).join('')}
        ${sg.judge.length ? `<tr class="group-row"><td colspan="5">판단할 수 없는 품목</td></tr>${sg.judge.map(it => `<tr class="judge"><td>${itemLink(it)}</td><td class="num">${NA}</td><td class="num">${pct(it.relInterest)}</td><td class="num">${pct(it.yoyInterest)}</td><td class="small">${esc(it.naReason)}</td></tr>`).join('')}` : ''}
        </tbody></table></div>`;
      notes = `<ul class="ev-notes">
        <li>ⓘ 두 지표의 기간이 달라요: 시장 ${esc(D.meta.marketPeriod)} · 관심 ${esc(D.meta.interestPeriod)}</li>
        <li>ⓘ 16개 품목 모두 작년보다 클릭이 줄었어요(중앙값 ${pctText(D.meta.interestMedianYoY)}). 네이버 쇼핑 이용 방식이 바뀐 영향으로 보여, 다른 품목과 비교한 값으로 판단해요.</li>
        <li>ⓘ 경계 품목: 시장이나 관심이 +3%p 미만이라 값이 0에 가까워 다음 계산에서 바뀔 수 있어요. 선정에는 영향이 없어요.</li>
        <li>선정 규칙: 시장 성장 &gt; 0 이고 관심(다른 품목 대비) &gt; 0, 관심 높은 순 최대 3개. 시장 값이 없는 품목은 후보가 아니에요.</li></ul>`;
    } else if (sg.id === 'season') {
      table = `<div class="table-wrap"><table><thead><tr><th>품목</th><th>준비 시작</th><th>성수기</th><th>시작까지</th><th>12개월</th></tr></thead><tbody>
        ${sg.items.map(it => { const n = soonest(it); return `<tr><td>${itemLink(it)}</td><td>${range(it.prep)}</td><td>${range(it.peak)}</td><td>${n === 0 ? '지금' : n + '개월 뒤'}</td><td>${seasonBand(it)}</td></tr>`; }).join('')}
        </tbody></table></div>${seasonLegend}`;
      notes = '<ul class="ev-notes"><li>ⓘ 과거 2년 패턴 기준이에요. 올해 수요를 예측하지 않아요.</li></ul>';
    } else if (sg.id === 'gaps') {
      table = `<div class="table-wrap"><table><thead><tr><th>품목</th><th>비어 있는 값</th><th>사유</th><th>영향</th></tr></thead><tbody>
        ${sg.items.map(it => `<tr><td>${itemLink(it)}</td><td>${it.naReason ? '시장 성장률' : '시장 가격'}</td><td class="small">${esc(it.naReason || it.priceGap)}</td><td class="small">${it.naReason ? '등급 N/A · 동반 상승 판단 불가' : '변동성은 나머지 21개월로 계산'}</td></tr>`).join('')}
        </tbody></table></div>`;
      notes = '<ul class="ev-notes"><li>ⓘ 빈 값은 0으로 채우지 않아요. 근거가 확보되기 전에는 판단을 보류해요.</li></ul>';
    }
    return `${head}<p class="small">기준: ${esc(sg.basis)}</p>${table}${notes}
      <p class="small">출처: BS01 시장 지표 · NAVER 데이터랩 쇼핑인사이트(파생 지표) · KAMIS ${syn} · 관심 지수는 판매량이 아니에요 · 검토 신호이며 구매 추천이 아니에요</p>
      ${sg.questions.length ? `<div class="ev-questions"><h3>이 신호로 질문하기</h3>${sg.questions.map(q => `<button type="button" class="q-btn" data-ask="${esc(q)}">${esc(q)}</button>`).join('')}
        <p class="small">누르면 AI 소싱 질문창에 흐린 글씨로 들어가요. Tab을 누르면 채워지고, 보내야 실행돼요.</p></div>` : ''}`;
  }
  function screenEvidence(id) {
    const sg = sigById[id] || sigById.growth;
    main().innerHTML = `
      <div class="page-head"><div><a class="back" href="#brief">‹ 신호 목록으로</a><h1>근거 보기</h1>
        <div class="sub">${esc(D.meta.briefingWeek)} 기준 ${syn}</div></div></div>
      <nav class="sig-tabs" aria-label="신호">${SIGNALS.map(s => `<a href="#evidence-${s.id}" class="${s.id === sg.id ? 'active' : ''}" ${s.id === sg.id ? 'aria-current="page"' : ''}>${esc(s.title)}</a>`).join('')}</nav>
      <section class="card ev-card">${evidenceBody(sg)}</section>`;
    bindAsk();
  }
  function bindAsk() { main().querySelectorAll('[data-ask]').forEach(b => b.addEventListener('click', () => suggestQuestion(b.dataset.ask))); }

  /* ---- 품목 상세 ---- */
  function screenItem(id) {
    const it = byId[id];
    if (!it) { main().innerHTML = '<p class="empty">품목을 찾을 수 없어요.</p>'; return; }
    const inSignals = SIGNALS.filter(s => s.items.includes(it) || s.judge.includes(it));
    const tile = (label, value, foot) => `<div class="stat"><div class="label">${label}</div><div class="value">${value}</div><div class="foot">${foot}</div></div>`;
    main().innerHTML = `
      <div class="page-head"><div><button type="button" class="back as-link" id="back">‹ 이전으로</button>
        <div class="intel-head"><div><h1>${esc(it.name)} <span class="small">${it.group}</span></h1>
        <div class="sub">품목 상세 · 데이터 기준월 ${D.meta.dataAsOf} ${syn}</div></div>${gradeBadge(it.grade, true)}</div></div></div>
      <div class="grid g5">
        ${tile('시장 성장', pct(it.marketGrowth), '최근 12개월')}
        ${tile('관심 (다른 품목 대비)', pct(it.relInterest), '최근 3개월')}
        ${tile('관심 (작년 대비, 원래 값)', pct(it.yoyInterest), '16개 품목 모두 하락')}
        ${tile('가격 변동성', it.volatility.toFixed(1) + '%', '24개월 변동계수')}
        ${tile('최근 시장 가격', won(it.priceLatest), '시장 가격 ≠ 매입 원가')}
      </div>
      <div class="grid g2 section">
        <div class="card chart-card"><h2>월별 시장 가격</h2><div class="chart" id="item-chart"></div>${it.priceGap ? `<p class="small neg">${esc(it.priceGap)}</p>` : ''}</div>
        <div class="card"><h2>시즌</h2><div class="season-table">${seasonHead()}<div class="season-row"><span>${esc(it.name)}</span>${seasonBand(it)}</div>${seasonLegend}</div>
          <h2 style="margin-top:16px">이번 주 브리핑 신호</h2>
          ${inSignals.length ? `<ul class="plain">${inSignals.map(s => `<li><a href="#evidence-${s.id}">${esc(s.title)}</a>${s.judge.includes(it) ? ' <span class="small">(판단 불가)</span>' : ''}</li>`).join('')}</ul>` : '<p class="small">이번 주 해당 신호 없음</p>'}
          <h2 style="margin-top:16px">확인할 점</h2>
          <ul class="plain">${it.concerns.concat(it.needs).map(c => `<li>${esc(c)}</li>`).join('')}</ul>
          <button type="button" class="btn primary-soft" data-ask="${esc(it.name)}의 시장과 관심 근거를 보여 줘">이 품목으로 질문하기</button>
        </div>
      </div>
      <p class="small" style="margin-top:12px">${it.grade === 'N/A' ? esc(it.naReason) + ' · ' : ''}등급은 상대적인 검토 우선순위예요. 판매 가능성·수익성을 뜻하지 않아요. 도입 시뮬레이션·도입 검토 기록 탭은 이 시안에 포함하지 않았어요.</p>`;
    document.getElementById('back').addEventListener('click', () => (history.length > 1 ? history.back() : (location.hash = '#ai')));
    bindAsk();
    pendingCharts.push({ el: 'item-chart', items: [it] });
  }

  /* ---- 대화 ---- */
  function screenChat(cid) {
    const c = findConv(cid);
    if (!c) { main().innerHTML = '<div class="notice na">대화를 찾을 수 없어요. 삭제됐을 수 있어요. <a href="#history">대화 기록 전체 보기</a></div>'; return; }
    const reps = [...c.reports].sort((a, b) => b.no - a.no);
    main().innerHTML = `
      <div class="crumb"><a href="#history">대화 기록</a> › <b>${esc(c.title)}</b></div>
      <div class="page-head"><div><h1>${esc(c.title)}</h1><div class="sub">시작 ${esc(c.createdAt)} · 리포트 ${reps.length}개</div></div>
        <div class="head-actions"><button type="button" class="btn" id="rename">이름 바꾸기</button><button type="button" class="btn danger-outline" id="del">대화 삭제</button></div></div>
      <ul class="rep-cards">${reps.map(r => `<li class="card rep-card">
        <a href="#report-${c.id}-${r.id}" class="rep-title">${r.status === 'running' ? '<span class="spin"></span>' : ''}${esc(reportName(r))}</a>
        <span class="status ${r.draft ? 'draft' : 'done'}">${r.status === 'running' ? '만드는 중' : r.draft ? '초안' : '생성됨'}</span>
        <p class="rep-q">“${esc(r.question)}”</p><span class="small">${esc(r.createdAt)}</span></li>`).join('')}</ul>
      <p class="small">수정하려면 리포트를 열고 [리포트 수정하기]를 누르세요. 같은 대화에 새 리포트가 추가되고 원래 리포트는 남아요.</p>`;
    document.getElementById('rename').addEventListener('click', () => renameModal('대화 이름 바꾸기', c.title, v => { c.title = v; }));
    document.getElementById('del').addEventListener('click', () => confirmDeleteConv(c.id));
  }

  /* ---- 리포트 ---- */
  function stepsHtml(r) {
    const k = Math.min(STEPS.length, Math.floor((Date.now() - r.startedAt) / STEP_MS));
    return STEPS.map((s, i) => `<li class="${i < k ? 'done' : i === k ? 'run' : ''}"><span class="dot">${i < k ? '✓' : ''}</span>${s}</li>`).join('');
  }
  function updateSteps(r) { const ul = document.getElementById('steps'); if (ul) ul.innerHTML = stepsHtml(r); }

  function screenReport(cid, rid) {
    const c = findConv(cid), r = findReport(cid, rid);
    if (!r) { main().innerHTML = '<div class="notice na">리포트를 찾을 수 없어요. 삭제됐을 수 있어요. <a href="#history">대화 기록 전체 보기</a></div>'; return; }
    const running = r.status === 'running';
    const actions = running ? '' :
      `<button type="button" class="btn" id="edit">리포트 수정하기</button>${r.draft ? '<button type="button" class="btn primary" id="gen">리포트 생성하기</button>' : ''}`;
    const charts = [];
    main().innerHTML = `
      <div class="report-top">
        <div class="crumb"><a href="#history">대화 기록</a> › <a href="#chat-${c.id}">${esc(c.title)}</a> › <b>${esc(reportName(r, true))}</b></div>
        <div class="head-actions">${actions}<button type="button" class="btn" id="more" aria-label="더 보기">⋯</button></div>
      </div>
      <div class="page-head"><div><h1>${esc(reportName(r))}</h1>
        <div class="sub">${running ? '만드는 중' : r.draft ? '초안 · 아직 생성 전' : '생성된 리포트'} · ${esc(r.createdAt)} ${syn}</div></div>
        <span class="status ${r.draft ? 'draft' : 'done'}">${running ? '탐험 중' : r.draft ? '초안' : '생성됨'}</span></div>
      <div class="card q-card"><span class="small">질문</span><p class="q-text">“${esc(r.question)}”</p>
        ${r.run.oos ? '' : `<p class="understood"><span class="small">이렇게 이해했어요</span> <b>${esc(r.run.label)}</b></p>`}</div>
      ${running ? `<section class="card explore" aria-live="polite"><div class="explore-head"><span class="compass" aria-hidden="true"></span><div><b>탐험 중…</b><div class="small">근거를 모아 리포트 초안(9개 섹션)을 만들고 있어요. 다른 화면으로 가도 계속 진행돼요.</div></div></div><ul class="steps" id="steps">${stepsHtml(r)}</ul></section>`
        : `<article class="report-doc">${reportSections(r, charts)}</article>`}`;
    charts.forEach(ch => pendingCharts.push({ el: ch.id, items: ch.items }));

    document.getElementById('more').addEventListener('click', () => reportMenu(cid, rid));
    const ed = document.getElementById('edit');
    ed && ed.addEventListener('click', () => {
      const go = () => { S.mention = { cid, rid }; S.ghost = null; S.flash = true; location.hash = '#ai'; };
      if (S.mention && S.mention.rid !== rid) {
        openModal({ title: '멘션을 바꿀까요?', body: `<p>질문창에 이미 다른 리포트 멘션이 있어요. '${esc(reportName(r, true))}'로 바꿀까요?</p>`, actions: [{ label: '취소' }, { label: '바꾸기', kind: 'primary', fn: () => { setTimeout(go, 0); } }] });
      } else go();
    });
    const gen = document.getElementById('gen');
    gen && gen.addEventListener('click', () => { r.draft = false; save(); toast(`리포트 ${r.no}을(를) 생성했어요.`); render(); });
    main().querySelectorAll('[data-ev]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const row = document.getElementById(a.dataset.ev);
      if (!row) return;
      row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      row.classList.remove('hl'); void row.offsetWidth; row.classList.add('hl');
    }));
  }

  /* ---- 전체 보기 ---- */
  function screenHistory() {
    main().innerHTML = `
      <div class="page-head"><div><h1>대화 기록</h1><div class="sub">AI 소싱에서 시작한 대화와 그 대화에서 만든 리포트예요.</div></div></div>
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
        : `<div class="notice na">${qv ? '찾는 대화가 없어요.' : '아직 대화가 없어요. <a href="#ai">AI 소싱</a>에서 질문하면 여기에 기록돼요.'}</div>`;
      document.querySelectorAll('[data-rn]').forEach(b => b.addEventListener('click', () => { const c = findConv(b.dataset.rn); renameModal('대화 이름 바꾸기', c.title, v => { c.title = v; }); }));
      document.querySelectorAll('[data-dc]').forEach(b => b.addEventListener('click', () => confirmDeleteConv(b.dataset.dc)));
    };
    document.getElementById('hist-q').addEventListener('input', e => { S.histQ = e.target.value; draw(); });
    draw();
  }

  /* ---- 안내 ---- */
  function screenHelp() {
    main().innerHTML = `
      <div class="page-head"><div><h1>안내</h1><div class="sub">시연용 프로토타입 v2 (2026-12-07 팀 결정 반영)</div></div></div>
      <div class="grid g2">
        <div class="card"><h2>이 화면은</h2><ul class="plain">
          <li>모든 수치·등급은 <b>합성(가상) 값</b>이에요. 실제 분석 결과가 아니에요.</li>
          <li>AI 응답은 정해진 규칙으로 흉내 낸 시뮬레이션이에요. 실제 LLM을 호출하지 않아요.</li>
          <li>대화 기록은 이 브라우저에만 저장돼요. <button type="button" class="btn sm" id="reset">예시 대화로 초기화</button></li></ul></div>
        <div class="card"><h2>반영한 결정</h2><ul class="plain">
          <li>왼쪽 메뉴는 AI 소싱 · 대화 기록 두 개 (상품 탐색·상품 인텔리전스·후보 비교 메뉴 삭제)</li>
          <li>AI 요약 블록을 누르면 브리핑 상세 · 신호 순서 고정 · 품목 이름이 곧 키워드</li>
          <li>[근거 보기] = 신호 하나를 크게 펼친 화면 + 위쪽 가로 탭 + 탭에 맞춘 예상 질문</li>
          <li>신호 질문은 질문창에 흐린 글씨로 제안, Tab으로 채움, 자동 실행 없음</li>
          <li>질문하면 대화 기록의 새 대화 › [초안] 리포트로 이동, 고정 9개 섹션</li>
          <li>[리포트 생성하기]를 눌러야 리포트 · 수정은 @멘션으로 같은 대화에 새 리포트 추가</li>
          <li>삭제는 확인창, 초안이 연결되면 경고 문구 · 해당 품목 없는 신호는 한 줄로 접음</li></ul></div>
      </div>`;
    document.getElementById('reset').addEventListener('click', () => {
      openModal({ title: '예시 대화로 초기화할까요?', body: '<p>지금 대화 기록이 모두 지워지고 예시 대화 2개로 돌아가요.</p>',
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
    if (['brief', 'history', 'help'].includes(h)) return { name: h };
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
    window.FACharts.hideTip && window.FACharts.hideTip();
    const r = parseRoute();
    pendingCharts = [];
    if (r.name === 'brief') screenBrief();
    else if (r.name === 'evidence') screenEvidence(r.id);
    else if (r.name === 'item') screenItem(r.id);
    else if (r.name === 'chat') screenChat(r.cid);
    else if (r.name === 'report') screenReport(r.cid, r.rid);
    else if (r.name === 'history') screenHistory();
    else if (r.name === 'help') screenHelp();
    else screenAI();
    renderSidebar();
    drawCharts();
  }

  document.getElementById('sidebar').addEventListener('click', e => {
    const b = e.target.closest('[data-menu]');
    if (!b) return;
    const [cid, rid] = b.dataset.menu.split('|');
    reportMenu(cid, rid);
  });
  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); main().focus({ preventScroll: true }); });

  if (!load()) { seed(); save(); }
  // A report left "running" by a closed tab finishes on load.
  S.convs.forEach(c => c.reports.forEach(r => { if (r.status === 'running' && Date.now() - r.startedAt > STEPS.length * STEP_MS) r.status = 'done'; }));
  render();
})();
