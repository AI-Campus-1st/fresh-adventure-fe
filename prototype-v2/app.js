/**
 * fresh-adventure — Concept Prototype v2 (12/7 decisions): application logic.
 *
 * Screens (hash routes, letters/digits/hyphens only):
 *   #ai                  AI 소싱 — 이번 주 AI 요약 + 신호 카드 3개, 키워드 3개 + 질문창, 예상 질문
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
    const surge = ITEMS.filter(i => i.surge).sort((a, b) => b.surge - a.surge).slice(0, 3);
    return [
      { id: 'surge', title: '관심이 갑자기 늘었어요', demo: true, metric: '예년 같은 주 대비 관심',
        desc: '예년 같은 시기보다 관심이 크게 높은 품목',
        basis: '관심: 예년 같은 주 대비 1.8배 이상 (계절 효과 제거)',
        items: surge, judge: [],
        row: i => `예년 대비 ×${i.surge.toFixed(1)}`, val: i => `예년의 ${i.surge.toFixed(1)}배`,
        questions: [`관심 급상승 품목(${names(surge)})의 근거를 보여 줘`, `${surge[0] ? surge[0].name : ''} 관심이 갑자기 오른 이유를 정리해 줘`] },
      { id: 'season', title: '곧 제철이 시작돼요', demo: true, metric: '준비·성수기 시작까지',
        desc: '앞으로 3개월(12~2월) 안에 준비나 성수기가 시작되는 품목',
        basis: '성수기·준비 시작 월 (과거 2년 패턴)',
        items: season, judge: [],
        row: i => `준비 ${range(i.prep)} · 성수기 ${range(i.peak)}`, val: i => (soonest(i) === 0 ? '지금 준비' : soonest(i) + '개월 뒤 준비'),
        questions: [`다가오는 시즌 품목(${names(season)})의 준비 시기를 비교해 줘`, `${season[0] ? season[0].name : ''} 성수기 전에 확인할 점을 정리해 줘`] },
      { id: 'growth', title: '거래와 관심이 함께 늘고 있어요', metric: '시장 성장률 / 관심(다른 품목 대비)',
        desc: '시장도 커지고, 관심도 다른 품목보다 높은 품목',
        basis: '시장 최근 12개월 · 관심 최근 3개월(8~10월)',
        items: growth, judge: growthJudge,
        row: i => `시장 ${pctText(i.marketGrowth)} · 관심 다른 품목 대비 ${pctText(i.relInterest)}`, val: i => `거래 ${pctText(i.marketGrowth)} · 관심 ${pctText(i.relInterest)}`,
        questions: [`이번 주 '성장·관심 동반 상승' 품목(${names(growth)})의 근거를 비교해 줘`]
          .concat(boundary ? [`${boundary.name}${josa(boundary.name, '이', '가')} 경계 품목인 이유를 알려 줘`] : [])
          .concat([`${names(growth)}의 성수기는 언제야?`]) },
      { id: 'gaps', title: '근거를 더 확인해야 해요', demo: true,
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
    ? `이번 주 <b>${esc(dotNames(uNames))}</b>의 관심이 예년 같은 시기보다 크게 올랐어요.`
    : `이번 주 <b>${esc(dotNames(gNames))}</b>${josa(last(gNames), '은', '는')} 시장과 관심이 함께 오르고 있어요.`;
  const SUMMARY_HTML = `<b>${esc(dotNames(uNames))}</b>${josa(last(uNames), '은', '는')} 예년 같은 시기보다 관심이 크게 올랐어요. ` +
    `<b>${esc(dotNames(gNames))}</b>${josa(last(gNames), '은', '는')} 시장과 관심이 함께 오르는 흐름이고, ` +
    `<b>${esc(dotNames(sNames))}</b>${josa(last(sNames), '은', '는')} 준비 시기가 다가와요.`;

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
          <a class="btn sm" href="#review-${it.id}">도입 검토 기록에서 입력 ›</a></div>` : ''}`;
    }
    const a = sm.inputs, res = simCalc(a), k = kamisOf(it);
    const pts = reviewPoints(it, a, res, k).sort((x, y) => PRIORITY.indexOf(x.id) - PRIORITY.indexOf(y.id));
    const rec = S.reviews[it.id];
    const newer = sm.source === 'review' && rec && rec.versions.length > sm.version;
    const srcLine = sm.source === 'question' ? '가정 출처: 질문에 입력한 값' : sm.source === 'draft' ? '가정 출처: 초안에서 입력한 값' : `가정 출처: 도입 검토 기록 v${sm.version} (${esc(sm.at)} 저장)${newer ? ' · <b class="neg">더 최신 기록 있음</b>' : ''}`;
    const diff = res.state === 'ok' && k ? (res.C - k.wholesale) / k.wholesale : null;
    return `<p class="small">${esc(it.name)} · ${srcLine}</p>
      <div class="table-wrap"><table><tbody>
        <tr><td class="rk-c">가정</td><td>판매가 ${a.P ? won0(+a.P) + '/kg' : '—'} (${esc(a.srcP)}) · 매입가 ${a.C ? won0(+a.C) + '/kg' : '—'} (${esc(a.srcC)}) · 예상 판매량 ${a.Q ? (+a.Q).toLocaleString('ko-KR') + 'kg' : '—'} (${esc(a.srcQ)}) · ${a.F ? '고정비 ' + won0(+a.F) : '고정비 미반영'}</td></tr>
        <tr><td class="rk-c">계산</td><td>${res.state === 'ok' ? `예상 매출 ${won0(res.rev)} · 마진율 ${pct1(res.margin)} · 참고 초도 발주 ${won0(res.amt)} (확정 아님) · 손익분기 ${res.be.toLocaleString('ko-KR')}kg (${pct1(res.beRate)})` : '계산할 수 없어요 (값 확인 필요)'}</td></tr>
        <tr><td class="rk-c">시장 참고값</td><td>${k ? `KAMIS 도매가 ${won0(k.wholesale)}/kg${diff !== null ? ` · 입력 매입가가 ${Math.abs(diff * 100).toFixed(1)}% ${diff >= 0 ? '높아요' : '낮아요'} (참고)` : ''} · 시장 도매가 ≠ 매입 원가` : '참고값 없음'}</td></tr>
        <tr><td class="rk-c">검토 포인트</td><td>${pts.length ? pts.map(x => `<b>${x.id}</b> ${esc(x.text)}`).join('<br>') : '해당 없음 (도입해도 된다는 뜻은 아니에요)'}</td></tr>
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
      ? `${names(firsts)}${josa(firsts[firsts.length - 1].name, '을', '를')} 우선 검토할 만해요. 거래와 관심이 함께 늘었어요.`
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
        fresh-adventure는 시장조사와 검토 근거를 정리해요. 발주·판매량 예측·최종 도입 결정은 MD와 조직이 해요.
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
    const ev = (it, kind = 'all') => `<span class="src-note">${esc(SRC[kind])}</span>`;
    const top = list[0];
    const boundary = list.filter(isBoundary);
    const SECS = [];

    SECS.push(['요약', `
      <div class="exec"><p class="exec-head"><span class="exec-tag">검토 결론</span>${esc(headlineFor(list, naList))}</p>
      <ul class="exec-list">${all.map(it => { const rv = reviewOf(it); return `<li><b>${esc(it.name)}</b> <span class="rv rv-${rv.key}">${rv.label}</span> <span>${esc(rv.reason)}</span> ${ev(it)}</li>`; }).join('')}</ul></div>
      ${run.simulation ? '<p class="notice info">마진·손익은 서비스가 예측하지 않아요. 판매가·매입가·판매량 가정을 넣으면 도입 시뮬레이션에서 계산할 수 있어요.</p>' : ''}
      <p class="small">${esc(TYPE_LABEL[run.type])} 기준 · 관찰 기간 거래 ${esc(D.meta.marketPeriod)}, 관심 ${esc(D.meta.interestPeriod)} · 검토 우선순위이며 구매 추천이 아니에요.</p>`]);

    SECS.push(['후보 shortlist', `<div class="table-wrap"><table>
      <thead><tr><th>품목</th><th>분류</th><th>소싱 등급</th><th class="num">시장 성장</th><th class="num">관심 (다른 품목 대비)</th><th class="num">가격 변동성</th><th>성수기</th></tr></thead>
      <tbody>${all.map(it => `<tr id="row-${r.id}-${it.id}"><td>${itemLink(it)}</td><td>${it.group}</td><td>${gradeBadge(it.grade)}</td><td class="num">${pct(it.marketGrowth)}</td><td class="num">${pct(it.relInterest)}</td><td class="num">${it.volatility.toFixed(1)}%</td><td>${range(it.peak)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">조건에 맞는 품목이 없어요</td></tr>'}</tbody>
      </table></div>`]);

    const chartId = 'chart-' + r.id;
    if (list.length) charts.push({ id: chartId, items: list });
    SECS.push(['비즈니스 분석', `<ul>${list.map(it => `<li>${esc(it.name)}: 시장 성장 ${pctText(it.marketGrowth)} (최근 12개월), 최근 가격 ${won(it.priceLatest)}, 가격 변동성 ${it.volatility.toFixed(1)}% ${ev(it, 'biz')}${it.priceGap ? ` · <span class="neg">${esc(it.priceGap)}</span>` : ''}</li>`).join('')}</ul>
      ${list.length ? `<div class="card chart-card"><div class="small">월별 시장 가격 (원/kg, 24개월) ${syn}</div><div class="chart" id="${chartId}"></div></div>` : ''}
      <p class="small">시장 가격은 시장 평균 판매가이며 매입 원가나 마진이 아니에요.</p>`]);

    SECS.push(['마케팅 분석', `<ul>${all.map(it => `<li>${esc(it.name)}: 관심 다른 품목 대비 ${pctText(it.relInterest)} (작년 대비 원래 값 ${pctText(it.yoyInterest)}) ${ev(it, 'mkt')}</li>`).join('')}</ul>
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
      ${run.simulation && (!r.sim || r.sim.source === 'missing' || r.sim.unitIssue) ? '<li>마진·손익분기: 판매가·매입가·판매량 가정이 없어 계산하지 않았어요. 도입 검토 기록에서 가정을 넣어 계산해 보세요.</li>' : ''}
      <li>공급 조건·매입 원가·물류 확인은 서비스 범위 밖이며 MD가 직접 해요.</li></ul>`]);

    if (r.sim && r.sim.source !== 'missing' && r.sim.source !== 'noitem' && !r.sim.unitIssue) SECS.push(['도입 시뮬레이션 (MD 입력 가정)', simBlock(r, 'report')]);

    const firsts = list.filter(it => reviewOf(it).key === 'first');
    const nextItem = firsts[0] || list[0];
    SECS.push(['결론', `<div class="table-wrap"><table>
      <thead><tr><th>품목</th><th>검토 구분</th><th>이유</th><th>다음 할 일</th></tr></thead>
      <tbody>${all.map(it => { const rv = reviewOf(it); return `<tr><td><b>${esc(it.name)}</b></td><td><span class="rv rv-${rv.key}">${rv.label}</span></td><td>${esc(rv.reason)}</td><td>${esc(it.needs[it.needs.length - 1])}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="conclusion">${firsts.length ? `${esc(names(firsts))}${josa(firsts[firsts.length - 1].name, '을', '를')} 우선 검토 대상으로 보고, ` : ''}${nextItem ? `${esc(nextItem.name)}${nextItem.peak.length ? ` 성수기(${range(nextItem.peak)}) 전에` : ''} 공급처 견적과 산지 일정을 확인하는 것이 다음 단계예요.` : ''}</p>
      <p class="small">이 결론은 데이터로 본 검토 우선순위예요. 도입 여부는 공급 조건과 원가를 확인한 뒤 MD가 결정해요.</p>`]);

    return SECS.map(([title, body], k) => `<section class="rsec"><h2>${k + 1}. ${title}</h2>${body}</section>`).join('');
  }

  /** Draft = outline with key points: each of the 9 sections shows what it will cover and the main facts it will use.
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
      sec('후보 shortlist', `${n}개 품목 비교 표`, all.map(it => `${it.name} — 등급 ${it.grade} · 거래 ${pctText(it.marketGrowth)} · 관심 ${pctText(it.relInterest)} · 성수기 ${range(it.peak)}`), '전체 비교 표(가격 변동성 포함), 품목 링크'),
      sec('비즈니스 분석', '거래(시장) 성장과 시장 가격', list.map(it => `${it.name}: 거래 ${pctText(it.marketGrowth)} · 시장 가격 ${it.priceLatest.toLocaleString('ko-KR')}원/kg · 가격 ${lv(it, 'stable') === '상위' ? '안정적' : lv(it, 'stable') === '하위' ? '변동 큼' : '보통'}`), '24개월 시장 가격 그래프, 해석 문장'),
      sec('마케팅 분석', '관심과 시즌', all.map(it => `${it.name}: 관심 ${pctText(it.relInterest)} (다른 품목 대비)${it.surge ? ` · 최근 주 예년의 ${it.surge.toFixed(1)}배` : ''} · 성수기 ${range(it.peak)}${it.prep.length ? ` · ${range(it.prep)} 준비` : ''}`), '12개월 시즌 띠, 원래 값(작년 대비) 설명'),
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


      <section class="ol-sec">${head(3, '후보 shortlist')}
        <div class="table-wrap"><table class="ol-table"><thead><tr><th>품목</th><th>등급</th><th class="num">거래</th><th class="num">관심 (다른 품목 대비)</th><th>성수기</th><th>등급 이유</th></tr></thead><tbody>
        ${all.map(it => `<tr><td><b>${esc(it.name)}</b></td><td>${gradeBadge(it.grade)}</td><td class="num">${pct(it.marketGrowth)}</td><td class="num">${pct(it.relInterest)}</td><td>${range(it.peak)}</td>
          <td class="small">${it.grade === 'N/A' ? esc(it.naReason) : `거래 ${lv(it, 'growth')} · 관심 ${lv(it, 'interest')} · 가격 안정 ${lv(it, 'stable')}`}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">조건에 맞는 품목이 없어요</td></tr>'}
        </tbody></table></div></section>

      <section class="ol-sec">${head(4, '비즈니스 분석')}
        ${tbl(['품목', '거래 (시장 성장)', '최근 시장 가격', '가격 안정'], list.map(it => [`<b>${esc(it.name)}</b>`, pct(it.marketGrowth), won(it.priceLatest), `${lv(it, 'stable')} · 변동성 ${it.volatility.toFixed(1)}%`]), [1, 2])}</section>

      <section class="ol-sec">${head(5, '마케팅 분석')}
        ${tbl(['품목', '관심 (다른 품목 대비)', '최근 주 (예년 대비)', '성수기', '준비 시작'], all.map(it => [`<b>${esc(it.name)}</b>`, pct(it.relInterest), it.surge ? `${it.surge.toFixed(1)}배` : '—', range(it.peak), it.prep.length ? range(it.prep) : '—']), [1])}</section>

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
  const S = { convs: [], seq: 1, ghost: null, mention: null, draft: '', open: {}, showAll: false, memos: {}, basketOpen: false, reviews: {} };
  // Draft = outline of what the report will contain (cheap). Report = filled on request (리포트 생성하기).
  const DRAFT_STEPS = ['질문 해석', '자료 확인', '구성 잡기'];
  const WRITE_STEPS = ['지표 조회', '문서 검색', '문장 작성', '출처 정리'];
  const STEP_MS = 900;
  const busy = r => r.status === 'running' || r.status === 'writing';
  const stepsOf = r => (r.status === 'writing' ? WRITE_STEPS : DRAFT_STEPS);
  const startOf = r => (r.status === 'writing' ? r.writeStartedAt : r.startedAt);

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ convs: S.convs, seq: S.seq, memos: S.memos, seedV: S.seedV, reviews: S.reviews })); } catch (e) { /* storage unavailable: keep in memory */ }
  }
  function load() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (v && Array.isArray(v.convs)) { S.convs = v.convs; S.seq = v.seq || 1; S.memos = v.memos || {}; S.seedV = v.seedV || 1; S.reviews = v.reviews || {}; return true; }
    } catch (e) { /* ignore */ }
    return false;
  }
  const newId = p => p + (S.seq++);
  const findConv = cid => S.convs.find(c => c.id === cid);
  const findReport = (cid, rid) => { const c = findConv(cid); return c ? c.reports.find(r => r.id === rid) : null; };
  const reportName = (r, short) => `${r.draft ? '[초안] ' : ''}리포트 ${r.no}${short ? '' : ' · ' + r.subtitle}`;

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
      createdAt: when || stamp(new Date()), startedAt: Date.now(), memos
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
      if (Date.now() - startOf(r) >= stepsOf(r).length * STEP_MS) { if (r.status === 'writing') toast(`리포트 ${r.no}을(를) 생성했어요.`); r.status = 'done'; changed = true; }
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
      + (it.surge ? ` <span class="lead-sub">최근 주 관심이 예년 같은 주의 <b>${it.surge.toFixed(1)}배</b>예요(${esc(it.surgeSince)} 주부터).</span>` : '');
    const maxR = it.surge ? Math.max.apply(null, it.surgeWeeks.map(w => w.ratio)) : 0;
    const surgeBox = it.surge ? `
      <div class="surge-box">
        <div class="surge-text"><b>최근 몇 주 사이 관심이 갑자기 늘었어요</b>
          <span>아래 '관심'은 최근 3개월 평균이라, 최근 몇 주의 급상승이 아직 덜 반영됐어요.</span></div>
        <div class="surge-chart"><span class="wk-bars lg" role="img" aria-label="최근 8주 예년 대비 ${it.surgeWeeks.map(w => w.ratio).join(', ')}배">${it.surgeWeeks.map(w => `<i style="height:${Math.round(w.ratio / maxR * 100)}%" class="${w.ratio >= 1.8 ? 'hi' : ''}" title="${w.week} 예년의 ${w.ratio}배"></i>`).join('')}</span>
          <span class="wk-axis"><span>${esc(it.surgeWeeks[0].week)}</span><span>${esc(it.surgeWeeks[it.surgeWeeks.length - 1].week)}</span></span>
          <span class="small">최근 8주 · 예년 같은 주 대비</span></div>
      </div>` : '';
    const st = levelOf(RANKS.stable(it));
    const rows = [
      { label: '거래 성장', value: pct(it.marketGrowth), r: RANKS.growth(it),
        say: it.marketGrowth === null ? '이 기간 시장 데이터가 없어요' : `최근 12개월 동안 ${it.marketGrowth >= 0 ? '늘었어요' : '줄었어요'}` },
      { label: it.surge ? '관심 (3개월)' : '관심', value: pct(it.relInterest), r: RANKS.interest(it),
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
          <p class="it-note">${it.priceGap ? esc(it.priceGap) + ' · ' : ''}시장 평균 판매가이며 매입 원가가 아니에요.</p>
        </div>
        <div>
          <h3 class="it-h">시즌 <span class="it-verdict">${it.peak.length ? `성수기 ${range(it.peak)}${it.prep.length ? ` · ${range(it.prep)} 준비` : ''}` : '연중'}</span></h3>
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
      actions: [{ label: '닫기' }, { label: '도입 검토 기록', fn: () => { setTimeout(() => { location.hash = '#review-' + it.id; }, 0); } }, { label: '이 품목으로 질문하기', kind: 'primary', fn: () => {
        const q = `${it.name}의 거래와 관심 근거를 보여 줘`;
        if (parseRoute().name === 'ai') { placeQuestion(q); S.flash = true; setTimeout(() => { render(); const t = document.getElementById('q'); t && t.scrollIntoView({ block: 'center' }); }, 0); }
        else suggestQuestion(q);
      } }]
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
      body: `<p>리포트 ${conv.reports.length}개가 함께 삭제되고 되돌릴 수 없어요.</p>`,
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
    const aiActive = ['ai', 'evidence', 'item', 'review'].includes(cur.name);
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
      <a class="brand" href="#ai"><span class="brand-mark" aria-hidden="true">fa</span><span><b>fresh-adventure</b><small>Intelligent Sourcing</small></span></a>
      <nav class="nav" aria-label="주 메뉴">
        <a href="#ai" class="${aiActive ? 'active' : ''}">AI 소싱</a>
        <a href="#history" class="conv-mobile ${cur.name === 'history' ? 'active' : ''}">대화 기록</a>
      </nav>
      <div class="conv-section">
        <div class="conv-head">대화 기록 <span class="small">${convs.length}</span></div>
        ${convs.length ? `<div class="conv-scroll"><ul class="conv-list">${list}</ul></div>` : '<p class="small conv-empty">AI 소싱에서 질문하면 여기에 기록돼요.</p>'}
        <div class="conv-foot">
          <a class="conv-all ${cur.name === 'history' ? 'active' : ''}" href="#history">전체 보기 ›</a>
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
    const icon = {
      surge: '<path d="M5 19 19 5M9 5h10v10"/>',
      season: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
      growth: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
    };
    const head = sg => `<h3><svg class="sig-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon[sg.id]}</svg>${esc(sg.title)}</h3>`;
    const card = (sg, k) => `
      <button type="button" class="sig-card sig-${sg.id}" data-open="${sg.id}" data-pos="${k}" aria-label="${esc(sg.title)} 브리핑 상세 보기">
        ${head(sg)}
        ${sg.items.length ? `<ul class="sig-top">${sg.items.map((it, i) => `<li><span class="nm-wrap"><span class="nm">${esc(it.name)}</span>${gradeBadge(it.grade)}</span><span class="sv">${esc(sg.val(it))}</span></li>`).join('')}</ul>`
          : '<span class="sig-empty">이번 주 해당 품목이 없어요</span>'}
      </button>`;
    const ORDER = ['surge', 'season', 'growth'];
    const open = S.expanded && sigById[S.expanded] ? sigById[S.expanded] : null;
    const posOf = id => Math.max(0, ORDER.indexOf(id));
    // Questions under the input follow the open briefing tab; collapsed = one per signal card.
    const chipQs = open ? open.questions : ORDER.map(id => sigById[id].questions[0]).filter(Boolean);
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
      <header class="page-intro">
        <h1>어떤 소싱 기회를 찾고 계신가요?</h1>
        <p>이번 주 브리핑을 확인하고, 궁금한 품목과 시장을 질문하세요.</p>
      </header>

      <section class="brief-zone" aria-labelledby="zone-brief">
        <div class="zone-head"><h2 id="zone-brief" class="zone-label">이번 주 브리핑</h2><span class="small">${esc(D.meta.briefingWeek)} 기준</span></div>
        <p class="brief-copy">데이터를 근거로 찾은 이번 주 후보예요. 지금까지의 흐름이라, 앞으로의 판매와는 다를 수 있어요.
          <button type="button" class="info-btn" id="brief-info" aria-expanded="false" aria-controls="brief-info-text" aria-label="자세히">ⓘ</button></p>
        <p class="small brief-info" id="brief-info-text" hidden>검색 관심도와 도매 거래량은 판매량이 아니에요. 그래서 이 목록은 구매 추천이 아니라, 살펴볼 후보예요.</p>
        <p class="headline"><span class="spark" aria-hidden="true">✧</span> ${HEADLINE_HTML}</p>
        <div class="sig-cards ${open ? 'is-open' : ''}">${cardsHtml}</div>
        <p class="small zone-foot"><button type="button" class="as-link gaps-link" data-open-gaps>근거 보강이 필요한 품목 보기</button></p>
      </section>

      <section class="ask-zone" aria-labelledby="zone-ask">
        <div class="zone-head"><h2 id="zone-ask" class="zone-label">질문하기</h2><span class="small">보내면 대화 기록에 리포트 초안이 만들어져요</span></div>
        <div class="ask" id="ask">
          ${m ? `<div class="mention-row"><span class="mention-chip">@${esc(reportName(m, true))}<button type="button" id="mention-x" aria-label="멘션 지우기">×</button></span><span class="small">${esc(findConv(S.mention.cid).title)} 대화에 이어서 리포트를 만들어요</span></div>` : ''}
          ${m && (S.memos[m.id] || []).length ? `<div class="memo-chips"><span class="small">함께 보낼 수정 메모 ${S.memos[m.id].length}개</span>${S.memos[m.id].map(x => `<span class="memo-chip" title="${esc(x.quote || '리포트 전체')}">${x.quote ? `“${esc(x.quote.length > 18 ? x.quote.slice(0, 18) + '…' : x.quote)}”` : '[전체]'} → ${esc(x.note)}<button type="button" data-memo-x="${x.id}" aria-label="메모 빼기">×</button></span>`).join('')}</div>` : ''}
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
    const ib = document.getElementById('brief-info');
    ib && ib.addEventListener('click', () => { const t = document.getElementById('brief-info-text'); t.hidden = !t.hidden; ib.setAttribute('aria-expanded', String(!t.hidden)); });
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
      const maxR = Math.max.apply(null, sg.items.flatMap(it => it.surgeWeeks.map(w => w.ratio)));
      table = `<div class="table-wrap"><table><thead><tr><th>품목</th><th class="num">예년 같은 주 대비</th><th>최근 8주 추이</th><th>오르기 시작</th><th class="num">관심 (다른 품목 대비, 3개월)</th><th>비고</th></tr></thead><tbody>
        ${sg.items.map(it => `<tr><td>${itemBadge(it)}</td><td class="num"><b class="pos">×${it.surge.toFixed(1)}</b></td>
          <td><span class="wk-bars" role="img" aria-label="${esc(it.name)} 최근 8주 예년 대비 ${it.surgeWeeks.map(w => w.ratio).join(', ')}배">${it.surgeWeeks.map(w => `<i style="height:${Math.round(w.ratio / maxR * 100)}%" class="${w.ratio >= 1.8 ? 'hi' : ''}" title="${w.week} ×${w.ratio}"></i>`).join('')}</span></td>
          <td>${esc(it.surgeSince)} 주부터</td><td class="num">${pct(it.relInterest)}</td>
          <td class="small">${it.peak.length && it.peak.includes(12) ? '제철과 겹침 — 계절 효과를 뺀 값' : '제철 아님'}</td></tr>`).join('')}
        </tbody></table></div><span class="small legend-row"><i class="wk-key"></i>예년 같은 주 대비 배수 (막대가 진할수록 1.8배 이상)</span>`;
      notes = `<ul class="ev-notes">
        <li>ⓘ 예년 같은 주와 비교해서 매년 반복되는 제철 상승(계절 효과)은 빼고 봐요. 그래서 제철 시작만으로는 급상승에 잡히지 않아요.</li>
        <li>ⓘ 선정 규칙: 이번 주 관심이 예년 같은 주의 1.8배 이상, 높은 순 최대 3개.</li>
        <li>ⓘ 왜 올랐는지(뉴스·가격 변동·방송 등)는 데이터에 없어요. 원인은 질문해서 근거 문서로 확인하세요.</li>
        <li>ⓘ 급상승은 가격·재고가 금방 움직일 수 있어 가장 먼저 확인할 신호예요. 관심 지수는 판매량이 아니에요.</li></ul>`;
    } else if (sg.id === 'growth') {
      table = `<div class="table-wrap"><table><thead><tr><th>품목</th><th class="num">시장 성장</th><th class="num">관심 (다른 품목 대비)</th><th class="num">관심 (작년 대비, 원래 값)</th><th>비고</th></tr></thead><tbody>
        ${sg.items.map(it => `<tr><td>${itemBadge(it)}</td><td class="num">${pct(it.marketGrowth)}</td><td class="num">${pct(it.relInterest)}</td><td class="num">${pct(it.yoyInterest)}</td><td>${isBoundary(it) ? '<span class="boundary" title="값이 0에 가까워 다음 계산에서 바뀔 수 있어요">경계 품목 ⓘ</span>' : ''}</td></tr>`).join('')}
        ${sg.judge.length ? `<tr class="group-row"><td colspan="5">판단할 수 없는 품목</td></tr>${sg.judge.map(it => `<tr class="judge"><td>${itemBadge(it)}</td><td class="num">${NA}</td><td class="num">${pct(it.relInterest)}</td><td class="num">${pct(it.yoyInterest)}</td><td class="small">${esc(it.naReason)}</td></tr>`).join('')}` : ''}
        </tbody></table></div>`;
      notes = `<ul class="ev-notes">
        <li>ⓘ 두 지표의 기간이 달라요: 시장 ${esc(D.meta.marketPeriod)} · 관심 ${esc(D.meta.interestPeriod)}</li>
        <li>ⓘ 16개 품목 모두 작년보다 클릭이 줄었어요(중앙값 ${pctText(D.meta.interestMedianYoY)}). 네이버 쇼핑 이용 방식이 바뀐 영향으로 보여, 다른 품목과 비교한 값으로 판단해요.</li>
        <li>ⓘ 경계 품목: 시장이나 관심이 +3%p 미만이라 값이 0에 가까워 다음 계산에서 바뀔 수 있어요. 선정에는 영향이 없어요.</li>
        <li>선정 규칙: 시장 성장 &gt; 0 이고 관심(다른 품목 대비) &gt; 0, 관심 높은 순 최대 3개. 시장 값이 없는 품목은 후보가 아니에요.</li></ul>`;
    } else if (sg.id === 'season') {
      table = `<div class="table-wrap"><table><thead><tr><th>품목</th><th>준비 시작</th><th>성수기</th><th>시작까지</th><th>12개월</th></tr></thead><tbody>
        ${sg.items.map(it => { const n = soonest(it); return `<tr><td>${itemBadge(it)}</td><td>${range(it.prep)}</td><td>${range(it.peak)}</td><td>${n === 0 ? '지금' : n + '개월 뒤'}</td><td>${seasonBand(it)}</td></tr>`; }).join('')}
        </tbody></table></div>${seasonLegend}`;
      notes = '<ul class="ev-notes"><li>ⓘ 과거 2년 패턴 기준이에요. 올해 수요를 예측하지 않아요.</li></ul>';
    } else if (sg.id === 'gaps') {
      table = `<div class="table-wrap"><table><thead><tr><th>품목</th><th>비어 있는 값</th><th>사유</th><th>영향</th></tr></thead><tbody>
        ${sg.items.map(it => `<tr><td>${itemBadge(it)}</td><td>${it.naReason ? '시장 성장률' : '시장 가격'}</td><td class="small">${esc(it.naReason || it.priceGap)}</td><td class="small">${it.naReason ? '등급 N/A · 동반 상승 판단 불가' : '변동성은 나머지 21개월로 계산'}</td></tr>`).join('')}
        </tbody></table></div>`;
      notes = '<ul class="ev-notes"><li>ⓘ 빈 값은 0으로 채우지 않아요. 근거가 확보되기 전에는 판단을 보류해요.</li></ul>';
    }
    return `${head}<p class="small">기준: ${esc(sg.basis)}</p>${table}${notes}
      <p class="small">출처: BS01 시장 지표 · NAVER 데이터랩 쇼핑인사이트(파생 지표) · KAMIS ${syn} · 검색 관심도와 도매 거래량은 판매량이 아니에요. 그래서 이 목록은 구매 추천이 아니라, 살펴볼 후보예요.</p>
      ${sg.questions.length && !noQuestions ? `<div class="ev-questions"><h3>이 신호로 질문하기</h3>${sg.questions.map(q => `<button type="button" class="q-btn" data-ask="${esc(q)}">${esc(q)}</button>`).join('')}
        <p class="small">누르면 AI 소싱 질문창에 들어가요. 보내야 실행돼요.</p></div>` : ''}`;
  }
  function screenEvidence(id) {
    const sg = sigById[id] || sigById.growth;
    main().innerHTML = `
      <div class="page-head"><div><a class="back" href="#ai">‹ AI 소싱으로</a><h1>근거 보기</h1>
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
        <div class="it-actions"><a class="btn" href="#review-${it.id}">도입 검토 기록 ›</a><button type="button" class="btn primary" data-ask="${esc(it.name)}의 거래와 관심 근거를 보여 줘">이 품목으로 질문하기</button></div>
      </article>`;
    document.getElementById('back').addEventListener('click', () => (history.length > 1 ? history.back() : (location.hash = '#ai')));
    bindAsk();
    pendingCharts.push({ el: 'item-chart', items: [it] });
  }

  /* ---- 도입 검토 기록 + 내 가정으로 계산하기 (proposal v4.5 §4-8·§4-9, 이선진 제안) ----
   * Inputs are MD assumptions only; KAMIS values are shown beside the inputs and never auto-filled.
   * Results are "MD 입력 가정에 따른 계산", never predictions. Not used for grades or briefing. */
  const TODAY = new Date('2026-12-07T00:00:00');
  const KAMIS_DATE = '2026-10-31';
  const kamisOf = it => (it.priceLatest ? { retail: it.priceLatest, wholesale: Math.round(it.priceLatest * 0.68 / 10) * 10 } : null);
  const SRC_OPTS = { P: ['경쟁몰 조사', '기존 판매가', '내 추정'], C: ['공급사 견적', '기존 거래 단가', '내 추정'], Q: ['비슷한 상품 실적', '내 추정'], F: ['견적', '내 추정'] };
  const STATUS = ['초안', '검토 중', '보류', '결재 요청'];
  const won0 = v => Math.round(v).toLocaleString('ko-KR') + '원';
  const pct1 = v => (v * 100).toFixed(1) + '%';

  function simCalc(a) {
    const blank = v => v === '' || v === null || v === undefined;
    if (blank(a.P) || blank(a.C) || blank(a.Q)) return { state: 'na' };
    const P = +a.P, C = +a.C, Q = +a.Q, F = blank(a.F) ? null : +a.F;
    if ([P, C, Q].some(v => !isFinite(v) || v <= 0) || (F !== null && (!isFinite(F) || F < 0))) return { state: 'invalid' };
    const amt = Q * C, rev = Q * P, f = F || 0, be = Math.ceil((amt + f) / P);
    return { state: 'ok', P, C, Q, F, qty: Q, amt, rev, margin: (P - C) / P, gross: rev - amt, be, beRate: be / Q, noF: F === null };
  }
  function reviewPoints(it, a, r, k) {
    const out = [];
    const age = d => (d ? Math.floor((TODAY - new Date(d + 'T00:00:00')) / 86400000) : null);
    if (['P', 'C', 'Q'].some(x => a['src' + x] === '내 추정')) out.push({ id: 'P1', cell: '②', text: `가정 출처가 '내 추정'인 값이 있어요 (${['P', 'C', 'Q'].filter(x => a['src' + x] === '내 추정').map(x => ({ P: '판매가', C: '매입가', Q: '예상 판매량' }[x])).join(', ')}).` });
    if (r.state === 'ok' && r.beRate >= 0.7 && r.beRate <= 1) out.push({ id: 'P2', cell: '③', text: `손익분기 판매율이 ${pct1(r.beRate)}로 70% 이상이에요.` });
    if (r.state === 'ok' && r.P <= r.C) out.push({ id: 'P3', cell: '②③', text: '판매가가 매입가 이하예요. 가정한 조건에서 마진율이 0% 이하예요.' });
    if (r.state === 'ok' && r.beRate > 1) out.push({ id: 'P4', cell: '③', text: `손익분기 판매율이 ${pct1(r.beRate)}예요. 가정한 수량을 모두 팔아도 손익분기에 못 미치는 계산이에요.` });
    if (r.state === 'ok' && k) { const d = (r.C - k.wholesale) / k.wholesale; if (Math.abs(d) >= 0.3) out.push({ id: 'P5', cell: '②④', text: `입력 매입가와 시장 도매가 차이가 ${d > 0 ? '+' : '−'}${Math.abs(d * 100).toFixed(1)}%예요 (참고).` }); }
    if (it.grade === 'N/A') out.push({ id: 'P6', cell: '①', text: `소싱 등급이 N/A예요 (${it.naReason}).` });
    const old = ['P', 'C', 'Q', 'F'].filter(x => { const g = age(a['date' + x]); return g !== null && g >= 30 && !(x === 'F' && (a.F === '' || a.F == null)); });
    if (old.length) out.push({ id: 'P7', cell: '②', text: `확인 날짜가 30일 이상 지난 가정이 있어요 (${old.map(x => ({ P: '판매가', C: '매입가', Q: '예상 판매량', F: '고정비' }[x])).join(', ')}).` });
    return out;
  }
  const PRIORITY = ['P4', 'P3', 'P6', 'P2', 'P5', 'P1', 'P7'];

  function screenReview(id) {
    const it = byId[id];
    if (!it) { main().innerHTML = '<p class="empty">품목을 찾을 수 없어요.</p>'; return; }
    const rec = S.reviews[id] || (S.reviews[id] = { draft: { P: '', C: '', Q: '', F: '', srcP: '경쟁몰 조사', srcC: '공급사 견적', srcQ: '내 추정', srcF: '견적', dateP: '', dateC: '', dateQ: '', dateF: '', opinion: '', status: '초안' }, versions: [] });
    const a = rec.draft, k = kamisOf(it);
    const field = (key, label, unit, ref) => `
      <div class="sim-field">
        <label for="in-${key}">${label}${key === 'F' ? ' <span class="small">(선택)</span>' : ''}</label>
        <div class="sim-row"><input class="input" id="in-${key}" inputmode="numeric" value="${esc(a[key])}" placeholder="${key === 'F' ? '비우면 0' : '직접 입력'}"><span class="unit">${unit}</span></div>
        <div class="sim-src"><select class="input" id="src-${key}" aria-label="${label} 출처">${SRC_OPTS[key].map(o => `<option ${a['src' + key] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>
          <input class="input" type="date" id="date-${key}" value="${esc(a['date' + key])}" aria-label="${label} 확인 날짜"></div>
        ${ref || ''}
      </div>`;
    main().innerHTML = `
      <button type="button" class="back as-link" id="back">‹ 이전으로</button>
      <article class="card it-page review-doc" id="review-doc">
        <header class="it-head"><div><span class="small">도입 검토 기록</span><h2 class="it-name">${esc(it.name)}</h2><span class="it-group">${it.group} · 데이터 기준월 ${D.meta.dataAsOf}</span></div>
          <div class="it-grade">${gradeBadge(it.grade, true)}<span>${esc(GRADE_MEANING[it.grade])}</span></div></header>
        <p class="it-lead">이 품목을 <b>어떤 근거와 어떤 가정으로 검토했는지</b> 한 장으로 남겨요. 계산은 MD가 넣은 가정에 따른 것이고, 예측이나 추천이 아니에요.</p>

        <section class="it-sec"><h3 class="it-h">① 후보 근거 <span class="it-verdict">기록 시점 스냅샷</span></h3>
          <div class="table-wrap"><table><tbody>
            <tr><td class="rk-c">소싱 등급</td><td>${gradeBadge(it.grade)} ${esc(GRADE_MEANING[it.grade])}</td></tr>
            <tr><td class="rk-c">거래 (시장 성장)</td><td>${pct(it.marketGrowth)} <span class="small">최근 12개월</span></td></tr>
            <tr><td class="rk-c">관심 (다른 품목 대비)</td><td>${pct(it.relInterest)} <span class="small">최근 3개월</span></td></tr>
            ${it.grade === 'N/A' ? `<tr><td class="rk-c">N/A 사유</td><td>${esc(it.naReason)}</td></tr>` : ''}
          </tbody></table></div></section>

        <section class="it-sec"><h3 class="it-h">② 내 가정으로 계산하기 <span class="it-verdict">모두 MD가 직접 입력</span></h3>
          <div class="sim-grid">
            ${field('P', '판매가 P', '원/kg', k ? `<p class="sim-ref">참고: KAMIS 소매가 ${won0(k.retail)}/kg · ${KAMIS_DATE} 조사 · 자동으로 채우지 않아요</p>` : '<p class="sim-ref">참고값 없음</p>')}
            ${field('C', '매입가 C', '원/kg', k ? `<p class="sim-ref">참고: KAMIS 도매가 ${won0(k.wholesale)}/kg · ${KAMIS_DATE} 조사 · <b>시장 도매가 ≠ 매입 원가</b></p>` : '<p class="sim-ref">참고값 없음 · 시장 도매가 ≠ 매입 원가</p>')}
            ${field('Q', '예상 판매량 Q', 'kg', '<p class="sim-ref">참고값 없음 — 서비스에는 실제 판매 데이터가 없어요</p>')}
            ${field('F', '고정비 F', '원', '<p class="sim-ref">상세페이지 제작·촬영·입점비 등</p>')}
          </div></section>

        <section class="it-sec" id="rv-results"></section>
        <section class="it-sec" id="rv-ref"></section>
        <section class="it-sec" id="rv-points"></section>

        <section class="it-sec"><h3 class="it-h">⑤-2 MD 의견 <span class="it-verdict">최종 의견과 상태는 MD만 작성해요</span></h3>
          <textarea class="input md-op" id="md-op" rows="3" placeholder="예: 시즌 전 소량 테스트 후 확대 검토">${esc(a.opinion)}</textarea>
          <div class="md-row"><label class="small" for="md-st">상태</label><select class="input" id="md-st">${STATUS.map(x => `<option ${a.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
            <span class="small">'결재 요청'은 상태 표시일 뿐이에요. 결재 시스템과 연결되지 않아요.</span></div>
        </section>

        <section class="it-sec no-print"><div class="rv-actions">
          <span class="small">${rec.versions.length ? `저장된 기록 ${rec.versions.length}개 · 최근 v${rec.versions.length} (${esc(rec.versions[rec.versions.length - 1].at)})` : '아직 저장한 기록이 없어요'}</span>
          <div class="head-actions"><button type="button" class="btn" id="rv-print">1장 내보내기</button><button type="button" class="btn" id="rv-ask" ${rec.versions.length ? '' : 'disabled title="기록을 먼저 저장해 주세요"'}>이 기록으로 질문하기</button><button type="button" class="btn primary" id="rv-save">기록 저장 (v${rec.versions.length + 1})</button></div></div>
          ${rec.versions.length ? `<ul class="rv-versions">${rec.versions.slice().reverse().map(v => `<li><b>v${v.v}</b> ${esc(v.at)} · ${esc(v.status)} · ${v.summary}</li>`).join('')}</ul>` : ''}
        </section>
        <p class="it-note">시뮬레이션 결과와 검토 상태는 소싱 등급·브리핑·정렬에 쓰지 않아요. AI는 입력값을 대신 만들거나 추정하지 않아요.</p>
      </article>`;

    const draw = () => {
      const r = simCalc(a), pts = reviewPoints(it, a, r, k).sort((x, y) => PRIORITY.indexOf(x.id) - PRIORITY.indexOf(y.id));
      const resEl = document.getElementById('rv-results');
      resEl.innerHTML = `<h3 class="it-h">③ 계산 결과 <span class="it-verdict">MD 입력 가정에 따른 계산</span></h3>` + (r.state === 'na'
        ? '<p class="sim-na">판매가·매입가·예상 판매량을 모두 넣으면 계산해요. (하나라도 비면 계산하지 않아요 — N/A)</p>'
        : r.state === 'invalid' ? '<p class="sim-na warn">숫자를 다시 확인해 주세요. P·C·Q는 0보다 커야 하고, F는 0 이상이어야 해요.</p>'
        : `<div class="sim-out">
            <div class="so"><span>예상 매출</span><b>${won0(r.rev)}</b><i>Q × P</i></div>
            <div class="so"><span>마진율</span><b class="${r.margin <= 0 ? 'neg' : ''}">${pct1(r.margin)}</b><i>(P − C) ÷ P</i></div>
            <div class="so"><span>예상 매출총이익</span><b class="${r.gross < 0 ? 'neg' : ''}">${won0(r.gross)}</b><i>매출 − 발주 금액</i></div>
            <div class="so"><span>참고 초도 발주</span><b>${r.qty.toLocaleString('ko-KR')}kg · ${won0(r.amt)}</b><i>확정 아님 · Q × C</i></div>
            <div class="so"><span>손익분기 판매량</span><b>${r.be.toLocaleString('ko-KR')}kg</b><i>(발주 금액 + F) ÷ P</i></div>
            <div class="so"><span>손익분기 판매율</span><b class="${r.beRate > 1 ? 'neg' : ''}">${pct1(r.beRate)}</b><i>발주분 중 팔아야 회수되는 비율</i></div>
          </div>
          ${r.noF ? '<p class="small">고정비 미반영</p>' : ''}
          ${r.P <= r.C ? '<p class="sim-na warn">가정한 조건에서 마진율 0% 이하예요.</p>' : ''}
          ${r.beRate > 1 ? '<p class="sim-na warn">가정한 수량을 모두 팔아도 손익분기에 못 미치는 계산이에요.</p>' : ''}`);
      const refEl = document.getElementById('rv-ref');
      const diff = r.state === 'ok' && k ? (r.C - k.wholesale) / k.wholesale : null;
      refEl.innerHTML = `<h3 class="it-h">④ 시장 참고값 <span class="it-verdict">시장 도매가 ≠ 매입 원가</span></h3>
        ${k ? `<div class="table-wrap"><table><tbody>
          <tr><td class="rk-c">KAMIS 소매가</td><td>${won0(k.retail)}/kg · ${KAMIS_DATE} 조사</td></tr>
          <tr><td class="rk-c">KAMIS 도매가</td><td>${won0(k.wholesale)}/kg · ${KAMIS_DATE} 조사</td></tr>
          <tr><td class="rk-c">입력 매입가와 차이</td><td>${diff === null ? '<span class="small">매입가를 넣으면 표시해요</span>' : `입력 매입가가 시장 도매가보다 ${Math.abs(diff * 100).toFixed(1)}% ${diff >= 0 ? '높아요' : '낮아요'} (참고)`}</td></tr>
        </tbody></table></div>` : '<p class="small">참고값 없음</p>'}`;
      const ptEl = document.getElementById('rv-points');
      ptEl.innerHTML = `<h3 class="it-h">검토 포인트 <span class="it-verdict">${pts.length ? `${pts.length}개 해당` : '해당 없음'}</span></h3>
        <ul class="rv-points">${['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7'].map(pid => { const hit = pts.find(x => x.id === pid); return `<li class="${hit ? 'hit' : ''}"><b>${pid}</b> ${hit ? esc(hit.text) : `<span class="small">${{ P1: "가정 출처가 '내 추정'인 값", P2: '손익분기 판매율 70% 이상', P3: '판매가 ≤ 매입가', P4: '손익분기 판매율 100% 초과', P5: '매입가와 KAMIS 도매가 차이 ±30% 이상', P6: '등급 N/A 또는 필수 지표 누락', P7: '확인 날짜 30일 이상 지남' }[pid]} — 해당 없음</span>`}</li>`; }).join('')}</ul>
        <div class="ai-op"><div class="ai-op-head"><b>⑤-1 AI 참고 의견</b> <span class="small">결정 아님</span>
          <button type="button" class="btn sm" id="ai-op-btn">AI 의견 보기</button></div>
          <div id="ai-op-body">${S.aiOpFor === id ? (pts.length
            ? `<ul class="plain">${pts.slice(0, 4).map(x => `<li>확인할 점: ${esc(x.text)} <span class="small">(${x.cell})</span></li>`).join('')}</ul>${pts.length > 4 ? `<p class="small">나머지 ${pts.length - 4}개는 위 검토 포인트 목록에서 볼 수 있어요.</p>` : ''}`
            : '<p class="small">걸린 검토 포인트가 없어요. 이 결과가 도입해도 된다는 뜻은 아니에요. 공급 조건과 원가는 MD가 확인해 주세요.</p>') : '<p class="small">버튼을 누를 때만 만들어요(자동 호출 없음). 걸린 검토 포인트만 문장으로 옮겨요.</p>'}</div></div>`;
      document.getElementById('ai-op-btn').onclick = () => { S.aiOpFor = id; draw(); };
      return { r, pts };
    };
    draw();
    ['P', 'C', 'Q', 'F'].forEach(key => {
      document.getElementById('in-' + key).addEventListener('input', e => { a[key] = e.target.value.replace(/[^\d.]/g, ''); if (e.target.value !== a[key]) e.target.value = a[key]; save(); draw(); });
      document.getElementById('src-' + key).addEventListener('change', e => { a['src' + key] = e.target.value; save(); draw(); });
      document.getElementById('date-' + key).addEventListener('change', e => { a['date' + key] = e.target.value; save(); draw(); });
    });
    document.getElementById('md-op').addEventListener('input', e => { a.opinion = e.target.value; save(); });
    document.getElementById('md-st').addEventListener('change', e => {
      if (e.target.value === '결재 요청' && !a.opinion.trim()) { e.target.value = a.status; toast("'결재 요청'으로 바꾸려면 MD 의견을 먼저 적어 주세요."); return; }
      a.status = e.target.value; save();
    });
    document.getElementById('rv-save').addEventListener('click', () => {
      const { r, pts } = draw();
      if (a.status === '결재 요청' && !a.opinion.trim()) { toast('MD 의견을 적어 주세요.'); return; }
      rec.versions.push({ v: rec.versions.length + 1, at: stamp(new Date()), status: a.opinion.trim() ? a.status : '초안', inputs: JSON.parse(JSON.stringify(a)),
        summary: r.state === 'ok' ? `마진율 ${pct1(r.margin)} · 손익분기 ${pct1(r.beRate)} · 검토 포인트 ${pts.length}개` : '계산 전 (N/A)' });
      save(); toast(`도입 검토 기록 v${rec.versions.length}을 저장했어요.`); render();
    });
    document.getElementById('rv-print').addEventListener('click', () => window.print());
    document.getElementById('rv-ask').addEventListener('click', () => {
      if (!rec.versions.length) { toast('기록을 먼저 저장해 주세요.'); return; }
      S.mention = null;
      suggestQuestion(`${it.name} 검토 기록도 넣어서 정리해 줘`);
    });
    document.getElementById('back').addEventListener('click', () => (history.length > 1 ? history.back() : (location.hash = '#item-' + id)));
  }

  /* ---- 대화 ---- */
  function screenChat(cid) {
    const c = findConv(cid);
    if (!c) { main().innerHTML = '<div class="notice na">대화를 찾을 수 없어요. 삭제됐을 수 있어요. <a href="#history">대화 기록 전체 보기</a></div>'; return; }
    const reps = [...c.reports].sort((a, b) => b.no - a.no);
    const nGen = reps.filter(r => !r.draft && !busy(r)).length, nDraft = reps.filter(r => r.draft).length;
    const stateOf = r => (busy(r) ? { k: 'busy', t: r.status === 'writing' ? '리포트 작성 중' : '초안 만드는 중' } : r.draft ? { k: 'draft', t: '초안' } : { k: 'done', t: '생성됨' });
    const memoN = r => (S.memos[r.id] || []).length;
    main().innerHTML = `
      <div class="crumb"><a href="#history">대화 기록</a> › <b>${esc(c.title)}</b></div>
      <div class="page-head chat-head"><div><h1>${esc(c.title)}</h1>
        <div class="chat-stats"><span>시작 ${esc(c.createdAt)}</span><span class="dotsep">·</span><span>리포트 <b>${reps.length}</b>개</span>
          <span class="stat-chip done">생성됨 ${nGen}</span><span class="stat-chip draft">초안 ${nDraft}</span></div></div>
        <div class="head-actions"><button type="button" class="btn" id="rename">이름 바꾸기</button><button type="button" class="btn danger-outline" id="del">대화 삭제</button></div></div>
      <ol class="rep-rows">${reps.map(r => { const st = stateOf(r); const parent = r.mentionOf ? findReport(c.id, r.mentionOf) : null; return `
        <li class="rep-row st-${st.k}">
          <a class="rep-link" href="#report-${c.id}-${r.id}" aria-label="${esc(reportName(r))} 열기">
            <span class="rep-no" aria-hidden="true">${r.no}</span>
            <span class="rep-main">
              <span class="rep-top"><b class="rep-name">${r.draft ? '[초안] ' : ''}리포트 ${r.no}</b><span class="rep-sub">${esc(r.subtitle)}</span></span>
              <span class="rep-q">“${esc(r.question)}”</span>
              <span class="rep-meta">${r.mentionOf ? `<span class="rep-thread">↳ ${parent ? '리포트 ' + parent.no : '리포트 ' + esc(r.mentionNo) + '(삭제됨)'}에서 수정</span>` : '<span class="rep-thread first">첫 질문</span>'}${(r.memos || []).length ? `<span>반영 메모 ${r.memos.length}</span>` : ''}${memoN(r) ? `<span class="memo-n">담아 둔 메모 ${memoN(r)}</span>` : ''}<span>${esc(r.createdAt)}</span></span>
            </span>
            <span class="rep-state ${st.k}">${st.k === 'busy' ? '<span class="spin"></span>' : ''}${st.t}</span>
            <span class="rep-go" aria-hidden="true">›</span>
          </a>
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

  const EXPORT_CSS = `body{font-family:"IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;color:#1f2a24;max-width:880px;margin:32px auto;padding:0 20px;line-height:1.65;font-size:14px}
h1{font-size:22px;margin:4px 0}h2{font-size:16px;margin:26px 0 10px;padding-top:12px;border-top:1px solid #e5e7e0}
.small{font-size:12px;color:#5b6573}table{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0}th,td{border-bottom:1px solid #e5e7e0;padding:7px 10px;text-align:left;vertical-align:top}th{background:#f2f3ef;font-size:12px;color:#475569}
.num{text-align:right}.pos{color:#047857}.neg{color:#b91c1c}.exec{background:#f1f8ef;border:1px solid #dcefd8;border-radius:10px;padding:12px 14px}
.exec-head{font-size:15px;font-weight:600}.exec-tag{font-size:11px;font-weight:700;color:#fff;background:#15803d;border-radius:5px;padding:1px 7px;margin-right:6px}
.exec-list{list-style:none;padding:0;margin:0}.exec-list li{margin:4px 0}.rv{font-size:11px;font-weight:700;border-radius:999px;padding:1px 8px;border:1px solid}
.rv-first{color:#166534;background:#dcfce7;border-color:#bbf7d0}.rv-cond{color:#1e40af;background:#eff6ff;border-color:#bfdbfe}.rv-care{color:#92400e;background:#fffbeb;border-color:#fde68a}.rv-hold{color:#475569;background:#f1f5f9;border-color:#cbd5e1}
.grade{display:inline-block;min-width:24px;text-align:center;font-weight:700;font-size:12px;border-radius:5px;padding:1px 5px;border:1px solid}.grade-S{background:#d1fae5;color:#065f46;border-color:#6ee7b7}.grade-A{background:#dcfce7;color:#166534;border-color:#bbf7d0}.grade-B{background:#dbeafe;color:#1e40af;border-color:#bfdbfe}.grade-C{background:#fef3c7;color:#92400e;border-color:#fde68a}.grade-D{background:#fee2e2;color:#991b1b;border-color:#fecaca}.grade-NA{background:#f1f5f9;color:#475569;border:1px dashed #cbd5e1}
.src-note{font-size:11.5px;color:#5b6573}.conclusion{font-size:15px;font-weight:600}.notice{border-left:3px solid #16a34a;background:#ecfbe8;padding:8px 12px;border-radius:6px}
.season-band{display:inline-grid;grid-template-columns:repeat(12,14px);gap:2px;vertical-align:middle}.season-band.head i{font-style:normal;font-size:10px;color:#5b6573;text-align:center}.sb{display:inline-block;width:14px;height:12px;border-radius:3px;background:#f2f3ef;border:1px solid #e5e7e0}.sb.prep{background:#bbf7d0}.sb.peak{background:#16a34a}
.season-row{display:flex;gap:8px;align-items:center;margin:3px 0}.season-row>span:first-child{width:56px;font-weight:600}.season-table>.season-band.head{margin-left:64px}
.chart svg{width:100%;height:auto}.chart .grid{stroke:#e5e7e0}.chart .axis{font-size:11px;fill:#5b6573}.chart-legend{font-size:12px}.chart-legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px}a{color:#15803d}`;

  function downloadHtml(c, r) {
    const doc = document.getElementById('report-doc');
    if (!doc) return;
    const clone = doc.cloneNode(true);
    clone.querySelectorAll('a.item-link').forEach(a => a.replaceWith(document.createTextNode(a.textContent.replace(' ›', ''))));
    const title = `${c.title} — ${reportName(r)}`;
    const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${EXPORT_CSS}</style></head><body>${clone.innerHTML}</body></html>`;
    try {
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = `fresh-adventure_${c.title}_리포트${r.no}.html`.replace(/[\\/:*?"<>|\s]+/g, '_');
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
  function setupMemos(c, r) {
    const box = document.getElementById('report-doc') || main().querySelector('.outline');
    if (!box) return;
    const list = () => S.memos[r.id] || (S.memos[r.id] = []);
    markQuotes(box, list());
    // basket
    const basket = document.createElement('div');
    basket.className = 'memo-float memo-basket' + (S.basketOpen ? ' open' : '');
    const drawBasket = () => {
      const L = list();
      basket.innerHTML = `<button type="button" class="basket-btn" aria-expanded="${!!S.basketOpen}">수정 메모 <b>${L.length}</b></button>
        ${S.basketOpen ? `<div class="basket-panel" role="region" aria-label="수정 메모"><div class="bp-head"><b>수정 메모 ${L.length}개</b><span class="small">문장을 드래그하면 그 부분에 대한 메모를 담을 수 있어요</span></div>
          <div class="bp-general"><label class="small" for="bp-general-input">리포트 전체에 대한 메모</label>
            <textarea class="input" id="bp-general-input" rows="2" placeholder="예: 전체적으로 상사 보고용으로 더 짧게 정리해 줘"></textarea>
            <button type="button" class="btn sm bp-general-add">전체 메모 담기</button></div>
          ${L.length ? `<ol class="bp-list">${L.map(x => `<li>${x.quote ? `<span class="mq">“${esc(x.quote)}”</span>` : '<span class="mq mq-all">리포트 전체</span>'}<textarea class="input" data-note="${x.id}" rows="2" aria-label="수정 방향">${esc(x.note)}</textarea><button type="button" class="link-x" data-del="${x.id}" aria-label="메모 삭제">삭제</button></li>`).join('')}</ol>
          <button type="button" class="btn primary bp-send">메모 ${L.length}개로 수정하기</button>` : ''}</div>` : ''}`;
      basket.querySelector('.basket-btn').onclick = () => { S.basketOpen = !S.basketOpen; drawBasket(); };
      basket.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { S.memos[r.id] = list().filter(x => x.id !== b.dataset.del); save(); render(); });
      basket.querySelectorAll('[data-note]').forEach(t => t.oninput = () => { const x = list().find(y => y.id === t.dataset.note); if (x) { x.note = t.value; save(); } });
      const ga = basket.querySelector('.bp-general-add');
      ga && (ga.onclick = () => {
        const t = basket.querySelector('#bp-general-input'); const note = t.value.trim();
        if (!note) { t.focus(); return; }
        list().push({ id: 'm' + Date.now().toString(36), quote: null, note }); save(); toast('전체 메모를 담았어요.'); drawBasket();
      });
      const send = basket.querySelector('.bp-send');
      send && (send.onclick = () => { S.basketOpen = false; S.mention = { cid: c.id, rid: r.id }; S.ghost = null; S.flash = true; location.hash = '#ai'; });
    };
    document.body.appendChild(basket);
    drawBasket();
    // selection → floating button → note popover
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
          list().push({ id: 'm' + Date.now().toString(36), quote: text.length > 120 ? text.slice(0, 120) : text, note });
          save(); pop.remove(); toast('수정 메모를 담았어요.'); render();
        };
        ta.addEventListener('keydown', e => { if (e.key === 'Escape') pop.remove(); });
      };
    }, 0));
  }

  function screenReport(cid, rid) {
    const c = findConv(cid), r = findReport(cid, rid);
    if (!r) { main().innerHTML = '<div class="notice na">리포트를 찾을 수 없어요. 삭제됐을 수 있어요. <a href="#history">대화 기록 전체 보기</a></div>'; return; }
    const running = busy(r);
    const writing = r.status === 'writing';
    const actions = running ? '' :
      `<button type="button" class="btn" id="edit">리포트 수정하기</button>${r.draft ? '<button type="button" class="btn primary" id="gen">리포트 생성하기</button>' : (r.run.oos ? '' : '<button type="button" class="btn primary" id="dl">다운로드</button>')}`;
    const trash = `<button type="button" class="btn icon-btn danger-outline" id="del" aria-label="리포트 삭제" title="리포트 삭제"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>`;
    const charts = [];
    main().innerHTML = `
      <div class="report-top">
        <div class="crumb"><a href="#history">대화 기록</a> › <a href="#chat-${c.id}">${esc(c.title)}</a> › <b>${esc(reportName(r, true))}</b></div>
        <div class="head-actions">${actions}${trash}</div>
      </div>
      <div class="page-head"><div><h1 class="rtitle">${esc(reportName(r, true))} · <button type="button" class="subtitle-edit" id="subtitle" title="클릭해서 부제 수정">${esc(r.subtitle)}<span class="pen" aria-hidden="true">✎</span></button></h1>
        <div class="sub">${writing ? '리포트 작성 중' : running ? '초안 만드는 중' : r.draft ? '초안 · 리포트에 들어갈 구성안이에요' : '생성된 리포트'} · ${esc(r.createdAt)} ${syn}</div></div>
        <span class="status ${r.draft ? 'draft' : 'done'}">${writing ? '작성 중' : running ? '탐험 중' : r.draft ? '초안' : '생성됨'}</span></div>
      <div class="card q-card q-green"><span class="q-label">질문</span><p class="q-text">“${esc(r.question)}”</p>
        ${r.run.oos ? '' : `<div class="table-wrap q-table"><table><thead><tr><th>항목</th><th>내용</th></tr></thead><tbody>
          <tr><td>이렇게 이해했어요</td><td><b>${esc(r.run.label)}</b></td></tr>
          ${r.mentionOf ? `<tr><td>이어받은 리포트</td><td>${findReport(cid, r.mentionOf) ? '@' + esc(reportName(findReport(cid, r.mentionOf), true)) : '@리포트 ' + esc(r.mentionNo) + ' (삭제됨)'}</td></tr>` : ''}
          ${(r.memos || []).length ? `<tr><td>반영한 수정 메모</td><td><ul class="memo-applied">${r.memos.map(x => `<li>${x.quote ? `<span class="mq">“${esc(x.quote)}”</span>` : '<span class="mq mq-all">리포트 전체</span>'} → ${esc(x.note)}${/수치|숫자|값이|틀렸|틀린/.test(x.note) ? '<span class="memo-warn">숫자는 데이터 값이라 바꾸지 않아요. 출처를 확인해 주세요.</span>' : ''}</li>`).join('')}</ul></td></tr>` : ''}
          <tr><td>관찰 기간</td><td>거래 ${esc(D.meta.marketPeriod)} · 관심 ${esc(D.meta.interestPeriod)}</td></tr>
        </tbody></table></div>`}</div>
      ${running ? `<section class="card explore" aria-live="polite"><div class="explore-head"><span class="compass" aria-hidden="true"></span><div><b>${writing ? '리포트를 작성하고 있어요…' : '탐험 중…'}</b><div class="small">${writing ? '초안 구성대로 9개 섹션의 내용을 채우고 있어요.' : '질문을 해석하고 리포트에 무엇을 담을지 구성하고 있어요.'} 다른 화면으로 가도 계속 진행돼요.</div></div></div><ul class="steps" id="steps">${stepsHtml(r)}</ul></section>`
        : r.draft && !r.run.oos ? draftOutline(r) : `<article class="report-doc" id="report-doc">
            <header class="print-head"><span class="small">fresh-adventure 소싱 검토 리포트</span><h1>${esc(c.title)} — ${esc(reportName(r))}</h1>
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
    dl && dl.addEventListener('click', () => openModal({
      title: '리포트 다운로드',
      body: `<p>보고용으로 내려받을 형식을 골라 주세요.</p>
        <ul class="plain"><li><b>PDF로 저장</b> — 인쇄 화면에서 'PDF로 저장'을 고르면 돼요. 결재 첨부에 알맞아요.</li>
        <li><b>HTML 파일</b> — 그래프가 들어간 파일 하나로 받아요. 메일로 보내면 브라우저에서 바로 열려요.</li></ul>
        <p class="small">메뉴·버튼·질문 카드는 빠지고 리포트 문서만 들어가요. 일부 미리보기 환경에서는 다운로드·인쇄가 막혀 있을 수 있어요.</p>`,
      actions: [{ label: '취소' }, { label: 'HTML 파일', fn: () => { setTimeout(() => downloadHtml(c, r), 0); } }, { label: 'PDF로 저장', kind: 'primary', fn: () => { setTimeout(() => window.print(), 50); } }]
    }));
    const gen = document.getElementById('gen');
    gen && gen.addEventListener('click', () => { r.draft = false; r.status = 'writing'; r.writeStartedAt = Date.now(); save(); render(); renderSidebar(); });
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
      <div class="page-head"><div><h1>안내</h1><div class="sub">프로토타입 v2 (2026-12-07 팀 결정 반영)</div></div></div>
      <div class="grid g2">
        <div class="card"><h2>이 화면은</h2><ul class="plain">
          <li>모든 수치·등급은 <b>합성(가상) 값</b>이에요. 실제 분석 결과가 아니에요.</li>
          <li>AI 응답은 정해진 규칙으로 흉내 낸 시뮬레이션이에요. 실제 LLM을 호출하지 않아요.</li>
          <li>대화 기록은 이 브라우저에만 저장돼요. <button type="button" class="btn sm" id="reset">예시 대화로 초기화</button></li></ul></div>
        <div class="card"><h2>반영한 결정</h2><ul class="plain">
          <li>왼쪽 메뉴는 AI 소싱 · 대화 기록 두 개 (상품 탐색·상품 인텔리전스·후보 비교 메뉴 삭제)</li>
          <li>이번 주 AI 요약 아래에 신호 카드 3개(관심 급상승 · 다가오는 시즌 · 성장·관심 동반 상승) · 품목 이름이 곧 키워드</li>
          <li>[근거 보기] = 신호 하나를 크게 펼친 화면 + 위쪽 가로 탭 + 탭에 맞춘 예상 질문</li>
          <li>브리핑 질문을 누르면 질문창에 들어감 (쓰던 내용이 있으면 제안 줄로), 자동 실행 없음</li>
          <li>질문하면 대화 기록의 새 대화 › [초안]으로 이동 — 초안은 9개 섹션에 무엇이 들어갈지 보여 주는 구성안, [리포트 생성하기]를 누르면 내용을 채움</li>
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
    if ((m = h.match(/^review-([a-z]+)$/))) return { name: 'review', id: m[1] };
    if (['history', 'help'].includes(h)) return { name: h };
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
    else if (r.name === 'history') screenHistory();
    else if (r.name === 'help') screenHelp();
    else screenAI();
    renderSidebar();
    drawCharts();
  }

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
  // A report left "running" by a closed tab finishes on load.
  S.convs.forEach(c => c.reports.forEach(r => { if (busy(r) && Date.now() - (startOf(r) || 0) > stepsOf(r).length * STEP_MS) r.status = 'done'; }));
  render();
})();
