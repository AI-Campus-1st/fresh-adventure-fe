// 예시 모드 (`npm run dev:demo`, 12/31 지혜인, fe #94): be에 아직 없는 API만 개발 서버가 지어낸 예시로 답해요.
// 팀원이 각자 PC에서 도입 검토 ①~⑤를 처음부터 눌러 볼 수 있게 하려는 것이에요. 실제 서비스(Compose·배포)에는 들어가지 않아요.
//
// 지키는 것
// - 수집 데이터나 받아 둔 서버 응답을 파일로 두지 않아요. 시장 숫자는 그때그때 로컬 be(`POST /v1/simulations`)에 물어요.
// - 공급사는 지어낸 예시(`예시 A 농원` 등)이고, 메일 주소는 예약 도메인 example.com이에요. 실제 업체가 아니에요.
// - 11번가는 부르지 않아요(키가 필요하고 약관상 저장 금지). 행사 칸에는 '예시 모드에서는 불러오지 않아요'만 보여요.
// - 키·비밀값을 읽지 않아요.
// - 나머지 /v1 요청은 그대로 be로 넘겨요(vite.config.ts의 proxy).
//
// be API가 생기면(be #43 공급사, 목표 원가 target-plan, 행사 promo-market) 그 경로를 여기서 지우면 돼요.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const NOTE = '예시 모드: be에 아직 없는 API라 개발 서버가 예시로 답해요.';
const meta = (notes: string[] = []) => ({ as_of: null, sources: ['예시 모드(지어낸 데이터)'], notes: [NOTE, ...notes] });

// ---- 예시 공급사 (be #43 응답 모양, 이름·지역·메일은 지어낸 것) ----
// [이름, 업체 유형, 메일 있음, KAMIS 도매가 대비 배수(null = 가격 없음), 등록일(MM-DD), 지역, MOQ]
const FAKE = [
  ['예시 A 농원', '농업법인·농협', true, 1.06, '12-22', '충남', 100],
  ['예시 B 청과', '도매시장 법인', true, 1.13, '12-18', '서울', 30],
  ['예시 C 유통', '그 밖의 업체', true, 1.02, '12-21', '경남', 300],
  ['예시 D 영농조합', '농업법인·농협', false, 0.96, '12-19', '경남', 500],
  ['예시 E 공판장', '도매시장 법인', true, null, '12-15', '전북', null],
  ['예시 F 푸드', '그 밖의 업체', true, 0.88, '11-20', '전북', 50],
  ['예시 G 농협', '농업법인·농협', true, 1.21, '11-28', '경북', 20],
] as const;

type Assum = Record<string, unknown>;
type SimData = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export function exampleApi(api: string): Plugin {
  async function simulate(item_id: string, a: Assum): Promise<SimData> {
    const r = await fetch(api + '/v1/simulations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item_id, assumptions: a }) });
    const j = (await r.json()) as { data?: SimData };
    if (!r.ok || !j.data) throw new Error(`simulations ${r.status}`);
    return j.data;
  }
  const v = (x: number | null) => ({ value: x, source: null, checked_on: null });
  const withPrice = (a: Assum, k: string, x: number | null) => ({ ...a, [k]: { ...((a[k] as object) ?? {}), value: x } });
  // 시장 숫자만 받으려고 자리 값(매입 1원, 판매 10만 원, 1개)을 넣어요. 계산 결과는 쓰지 않아요.
  const PROBE: Assum = { selling_price: v(100000), purchase_price: v(1), quantity: v(1), fixed_cost: v(0), commission_pct: v(10), shipping_cost: v(0), packaging_cost: v(0), units_per_box: v(1) };

  async function suppliers(itemId: string, maxPrice: number | null) {
    let d: SimData = {};
    try {
      d = await simulate(itemId, PROBE);
    } catch {
      /* be 꺼짐: 가격 없이 */
    }
    const k = typeof d.kamis_reference_price === 'number' ? d.kamis_reference_price : null;
    const count = d.base_unit === 'count';
    const rows = FAKE.map(([name, type, hasEmail, f, day, region, moq], i) => {
      const unit = f === null || k === null ? null : Math.round((k * f) / 10) * 10;
      return {
        supplier_id: `S9${String(i + 1).padStart(2, '0')}`,
        supplier_name: name,
        supplier_type: type,
        has_email: hasEmail,
        listings: 3 + i,
        last_listed_on: `2026-${day}`,
        product: unit === null ? null : `${String(d.item_name_ko ?? '')} ${count ? '1개' : '10kg'} 예시 상품`,
        pack_kg: unit === null ? null : count ? null : 10,
        pack_price: unit === null ? null : count ? unit : unit * 10,
        unit_price: unit,
        price_listed_on: unit === null ? null : `2026-${day}`,
        within: unit === null || maxPrice === null ? null : unit <= maxPrice,
        region,
        moq,
        price_gap: unit === null || maxPrice === null ? null : unit - maxPrice,
        stale: (Date.parse('2026-12-30') - Date.parse(`2026-${day}`)) / 86400000 > 30,
      };
    });
    const priced = rows.filter((r) => r.unit_price !== null);
    return {
      data: {
        item_id: itemId,
        item_name_ko: d.item_name_ko ?? itemId,
        item_name_en: d.item_name_en ?? itemId,
        item_group: d.item_group ?? null,
        status: 'available',
        na_reason: null,
        base_unit: count ? 'count' : 'kg',
        max_price: maxPrice,
        supplier_count: rows.length,
        priced_count: priced.length,
        within_count: maxPrice === null ? null : priced.filter((r) => r.within).length,
        suppliers: rows,
        units: { max_price: 'krw', unit_price: 'krw', pack_price: 'krw', pack_kg: 'kg' },
      },
      meta: meta(['예시 업체예요. 단가는 KAMIS 도매가에 임의 배수를 곱한 지어낸 값이에요.']),
    };
  }

  // ① 목표 원가: 계산은 be(`target_margin_pct` → `target_margin.max_purchase_price`)가 해요. 광고비 나누기만 예시 모드가 해요.
  async function plan(item: string, a: Assum, selling: number) {
    const base = withPrice(withPrice(a, 'selling_price', selling), 'purchase_price', null);
    const t = await simulate(item, base);
    const be = await simulate(item, { ...base, target_margin_pct: 0 });
    return {
      sim: t,
      plan: {
        selling_price: selling,
        status: t.target_margin?.status ?? 'na',
        na_reason: t.target_margin?.na_reason ?? null,
        max_purchase_price: t.target_margin?.max_purchase_price ?? null,
        break_even_purchase_price: be.target_margin?.max_purchase_price ?? null,
      },
    };
  }
  async function overview(item: string, a: Assum) {
    try {
      const s = await simulate(item, withPrice(withPrice(withPrice(a, 'purchase_price', 1), 'selling_price', 100000), 'quantity', 1));
      const h = s.kamis_history as SimData | null;
      const rows = (h?.rows ?? []) as Array<{ ym: string }>;
      return {
        wholesale_latest: s.kamis_reference_price == null ? null : { price: s.kamis_reference_price, ym: s.kamis_reference_ym },
        wholesale_range:
          h && h.status === 'available'
            ? { from_ym: h.from_ym, to_ym: h.to_ym, months_with_price: h.months_with_price, min_price: h.min_price, min_ym: h.min_ym, max_price: h.max_price, max_ym: h.max_ym, last_ym: rows[rows.length - 1]?.ym ?? null }
            : null,
        retail: s.kamis_retail_reference_price == null ? null : { price: s.kamis_retail_reference_price, ym: s.kamis_retail_reference_ym, unit: s.kamis_retail_reference_unit, per_kg: s.kamis_retail_reference_price_per_kg ?? null },
      };
    } catch {
      return null;
    }
  }
  async function targetPlan(q: { item_id: string; assumptions: Assum; promo_price?: number | null; promo_ad_cost?: number | null }) {
    const a = q.assumptions;
    const ov = await overview(q.item_id, a);
    const regularPrice = (a.selling_price as { value: number | null } | undefined)?.value ?? null;
    const tm = a.target_margin_pct as number | undefined;
    if (regularPrice === null || tm === undefined) {
      return { data: { item_id: q.item_id, status: 'na', na_reason: '판매가와 목표 마진을 넣으면 계산해요.', regular: null, promo: null, promo_gap: null, market: null, overview: ov, notes: [] }, meta: meta() };
    }
    const reg = await plan(q.item_id, a, regularPrice);
    let promo = null;
    let gap = null;
    if (q.promo_price) {
      const p = await plan(q.item_id, a, q.promo_price);
      const qty = (a.quantity as { value: number | null } | undefined)?.value;
      const ad = q.promo_ad_cost && qty ? Math.round(q.promo_ad_cost / qty) : 0;
      const max = p.plan.max_purchase_price === null ? null : p.plan.max_purchase_price - ad;
      promo = { ...p.plan, max_purchase_price: max, ad_cost: q.promo_ad_cost ?? null };
      gap = max === null || reg.plan.max_purchase_price === null ? null : reg.plan.max_purchase_price - max;
    }
    let market = null;
    const notes: Array<{ key: string; text: string }> = [];
    if (reg.plan.max_purchase_price !== null) {
      const m = await simulate(q.item_id, withPrice(a, 'purchase_price', reg.plan.max_purchase_price));
      market = m.kamis_history ?? null;
      for (const n of (m.notes ?? []) as Array<{ key: string; text: string }>)
        if (n.key.startsWith('kamis_history')) notes.push({ ...n, text: n.text.replace('입력한 매입가', `목표 원가 ${reg.plan.max_purchase_price.toLocaleString('ko-KR')}원`) });
    }
    const s = reg.sim;
    for (const n of (s.notes ?? []) as Array<{ key: string; text: string }>) if (n.key === 'target_not_advice') notes.push(n);
    return {
      data: {
        item_id: q.item_id,
        item_name_ko: s.item_name_ko,
        base_unit: s.base_unit,
        status: 'available',
        na_reason: null,
        target_margin_pct: tm,
        regular: reg.plan,
        promo,
        promo_gap: gap,
        market,
        overview: ov,
        retail_reference: s.kamis_retail_reference_price == null ? null : { price: s.kamis_retail_reference_price, ym: s.kamis_retail_reference_ym, unit: s.kamis_retail_reference_unit, per_kg: s.kamis_retail_reference_price_per_kg ?? null },
        notes,
      },
      meta: meta(['숫자는 로컬 be 계산이고, 행사 광고비 나누기만 예시 모드가 해요.']),
    };
  }

  const body = (req: IncomingMessage) =>
    new Promise<unknown>((ok) => {
      let s = '';
      req.on('data', (c) => (s += c));
      req.on('end', () => {
        try {
          ok(s ? JSON.parse(s) : null);
        } catch {
          ok(null);
        }
      });
    });
  const send = (res: ServerResponse, status: number, b: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(b));
  };

  return {
    name: 'fa-example-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/v1/')) return next();
        const url = new URL(req.url, 'http://x');
        const m = req.method ?? 'GET';
        try {
          if (m === 'POST' && url.pathname === '/v1/simulations/target-plan') {
            const q = (await body(req)) as Parameters<typeof targetPlan>[0] | null;
            if (!q?.item_id || !q.assumptions) return send(res, 422, { code: 'invalid', message: 'item_id와 assumptions가 필요해요.' });
            return send(res, 200, await targetPlan(q));
          }
          const pm = url.pathname.match(/^\/v1\/items\/([^/]+)\/promo-market$/);
          if (m === 'GET' && pm) {
            return send(res, 200, { data: { item_id: pm[1], status: 'na', na_reason: '예시 모드에서는 11번가를 불러오지 않아요(be API 준비 전).' }, meta: meta() });
          }
          const sm = url.pathname.match(/^\/v1\/items\/([^/]+)\/suppliers$/);
          if (m === 'GET' && sm) {
            const mp = url.searchParams.get('max_price');
            return send(res, 200, await suppliers(sm[1]!, mp ? Number(mp) : null));
          }
          const em = url.pathname.match(/^\/v1\/suppliers\/(S9\d\d)\/email$/);
          if (m === 'GET' && em) {
            const i = Number(em[1]!.slice(2)) - 1;
            const f = FAKE[i];
            if (!f) return send(res, 404, { code: 'supplier_not_found', message: '없는 업체예요.' });
            if (!f[2]) return send(res, 404, { code: 'email_not_found', message: '메일 정보 없음' });
            return send(res, 200, {
              data: { supplier_id: em[1], supplier_name: f[0], email: `supplier${i + 1}@example.com`, email_source: '예시 모드', email_checked_at: null },
              meta: meta(['지어낸 예시 주소예요. 실제로 보내지 마세요.']),
            });
          }
        } catch (e) {
          return send(res, 502, { code: 'example_backend_down', message: `로컬 be(${api})에 물어보지 못했어요. be가 켜져 있는지 확인해 주세요. ${String(e).slice(0, 80)}` });
        }
        return next(); // 나머지는 proxy가 be로
      });
    },
  };
}
