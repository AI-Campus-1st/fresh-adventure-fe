/* fresh-adventure prototype v2 — 도입 시뮬레이션(BS03) 계산 자리 (fe #30, 이선진 화면 구성).
 *
 * 실제 서비스에서는 금액·비율·확인할 점·KAMIS 비교·매입가 변동 값을 **서버가 계산해 응답**으로 주고,
 * 화면은 받은 값으로 그리기만 해요. 프로토타입은 서버가 없어서 이 파일이 서버 역할을 대신해요.
 * API가 연결되면 FASim.run()만 `/v1/simulations` 호출로 바꾸면 돼요. 화면(app.js)은 응답 모양만 봐요.
 *
 * 필드 이름은 아직 정해지지 않았어요(API 연결 PR에서 선진·한승 확정 → fe #30). 아래 이름은 프로토타입용 임시 이름이에요.
 *
 * 요청 (buildRequest):
 *   { item_id, unit: 'kg'|'개',
 *     inputs: { P|C|Q|F: { value: '정수 문자열' | '', source: 코드값, checked_at: 'YYYY-MM-DD' | '' } } }
 *   출처 코드값: '내 추정' = own_estimate (확정). 나머지는 미정이라 지금은 화면 이름을 그대로 보내요.
 *
 * 응답 (run):
 *   { state: 'ok' | 'missing' | 'invalid' | 'error',
 *     missing: ['C', …], invalid: ['Q', …],                       // state가 missing/invalid일 때
 *     unit, qty, revenue, order_amount, fixed_cost (null = 미반영), cost, profit,
 *     margin, roi, be_qty, be_rate,                               // 비율은 0~1 (be_rate는 1을 넘을 수 있음)
 *     kamis: { price, unit, month, diff_pct, sample } | null,     // price null = '-' (최근 월 가격 없음)
 *     points: [{ id: 'P1'…'P7', inputs: ['C', …] }],              // 보여 줄 순서대로 (BUSINESS_ANALYTICS §5.8)
 *     sensitivity: { na: 사유 | null, caution: 문구 | null,
 *                    low|base|high: { price, margin, be_qty, be_rate } } }
 *
 * 계산 규칙: 매출 = Q × P (전량 판매 가정), 발주 금액 = Q × C, 비용 = 발주 금액 + 고정비,
 *   손익분기 판매량 = ⌈비용 ÷ P⌉, 손익분기 판매율 = 비용 ÷ 매출 (fe #24), 투자 수익률 = 이익 ÷ 비용.
 *   매입가 변동: 입력 매입가를 평소 가격(지수 100)으로 보고 BS02 idx_min·idx_max(최근 24개월)를 곱함.
 */
(function () {
  'use strict';
  const KEYS = ['P', 'C', 'Q', 'F'];
  const SOURCE_CODE = { '내 추정': 'own_estimate' }; // 나머지 코드값은 API 연결 때 정해짐 (fe #30)
  const ORDER = ['P4', 'P3', 'P6', 'P2', 'P5', 'P1', 'P7']; // 서버가 정하는 보여 줄 순서를 흉내 냄

  function buildRequest(item, draft, unit) {
    const inputs = {};
    KEYS.forEach(k => {
      const src = draft['src' + k] || '';
      inputs[k] = { value: String(draft[k] || ''), source: SOURCE_CODE[src] || src, checked_at: draft['date' + k] || '' };
    });
    return { item_id: item.id, unit, inputs };
  }

  /** ctx: 서버가 가진 값 — { kamis: {price, month, sample}|null, idx: {min, max}|null, idxNa, caution, grade, today: Date, fail } */
  function run(req, ctx) {
    if (ctx.fail) return { state: 'error' };
    const v = {}, missing = [], invalid = [];
    KEYS.forEach(k => {
      const s = req.inputs[k].value;
      if (s === '') { if (k !== 'F') missing.push(k); return; }
      if (!/^\d+$/.test(s) || (k !== 'F' && +s <= 0)) { invalid.push(k); return; }
      v[k] = +s;
    });
    if (invalid.length) return { state: 'invalid', invalid, missing };
    if (missing.length) return { state: 'missing', missing };

    const { P, C, Q } = v, noF = v.F === undefined, F = noF ? 0 : v.F;
    const order = Q * C, revenue = Q * P, cost = order + F, profit = revenue - cost;
    const at = price => { const t = Q * price + F; return { price, margin: (P - price) / P, be_qty: Math.ceil(t / P), be_rate: t / revenue }; };
    const base = at(C);

    let kamis = null;
    if (ctx.kamis) {
      const price = ctx.kamis.price;
      kamis = { price, unit: req.unit, month: ctx.kamis.month, sample: !!ctx.kamis.sample, diff_pct: price ? (C - price) / price : null };
    }

    let sensitivity;
    if (!ctx.idx) sensitivity = { na: ctx.idxNa || '가격 변동 폭을 계산할 수 없어요.', caution: ctx.caution || null };
    else sensitivity = { na: null, caution: ctx.caution || null, low: at(Math.round(C * ctx.idx.min / 100)), base, high: at(Math.round(C * ctx.idx.max / 100)) };

    const hit = {};
    const age = d => (d ? Math.floor((ctx.today - new Date(d + 'T00:00:00')) / 86400000) : null);
    const own = ['P', 'C', 'Q'].filter(k => req.inputs[k].source === 'own_estimate');
    if (own.length) hit.P1 = own;
    if (profit >= 0 && base.be_rate >= 0.7) hit.P2 = [];
    if (P <= C) hit.P3 = [];
    if (profit < 0) hit.P4 = [];
    if (kamis && kamis.diff_pct !== null && Math.abs(kamis.diff_pct) >= 0.3) hit.P5 = [];
    if (ctx.grade === 'N/A') hit.P6 = [];
    const old = KEYS.filter(k => v[k] !== undefined && age(req.inputs[k].checked_at) !== null && age(req.inputs[k].checked_at) >= 30);
    if (old.length) hit.P7 = old;
    const points = ORDER.filter(id => hit[id]).map(id => ({ id, inputs: hit[id] }));

    return { state: 'ok', unit: req.unit, qty: Q, revenue, order_amount: order, fixed_cost: noF ? null : F, cost, profit,
      margin: base.margin, roi: profit / cost, be_qty: base.be_qty, be_rate: base.be_rate, kamis, points, sensitivity };
  }

  window.FASim = { buildRequest, run, KEYS };
})();
