// 시연·화면 사진용 `?seed=1`(주소에 붙였을 때만 실행): 둘러보기·화면 사진용 예시 데이터(도입 검토 기록·요청·견적)를 이 브라우저에 채워요. 업체 이름은 가짜 예시예요.
// 결과 숫자는 지어내지 않고 서버 계산(POST /v1/simulations)으로 받아 넣어요.
import { apiPost } from '../services/api/client';
import type { SimulationBody } from '../services/api/simulationTypes';
import type { Flow, Quote } from '../features/review/flow';
import type { SavedRecord } from '../features/review/RecordStep';
import { restoreDraft, toAssumptions } from '../features/review/useSimulation';

const q = (price: number, on: string, extra: Partial<Quote> = {}): Quote => ({
  price, terms: '부가세 별도, 배송비 포함', moq: '100kg', grade: '특', ship: '주 2회', shelf: '5일', pack: '2kg 상자', promoShare: '', via: '메일', on, ...extra,
});

const FLOWS: Record<string, Flow> = {
  F01: {
    picks: [
      { id: 'ex-a', name: '예시 A 농원', type: '생산자', price: 11000, source: 'listed', hasEmail: true },
      { id: 'ex-b', name: '예시 B 영농조합', type: '영농조합', price: 12500, source: 'listed', hasEmail: true },
      { id: 'ex-c', name: '예시 C 상회', type: '도매', price: 10500, source: 'own', hasEmail: false },
    ],
    requested: ['ex-a', 'ex-b'],
    quotes: { 'ex-a': q(10800, '2026-12-29') },
    alt: null,
    detail: null,
  },
  F05: {
    picks: [
      { id: 'ex-d', name: '예시 D 농장', type: '생산자', price: 9000, source: 'listed', hasEmail: true },
      { id: 'ex-e', name: '예시 E 작목반', type: '작목반', price: 9800, source: 'listed', hasEmail: true },
    ],
    requested: ['ex-d', 'ex-e'],
    quotes: { 'ex-d': q(8700, '2026-12-28', { moq: '200kg', grade: '상', shelf: '7일' }), 'ex-e': q(9500, '2026-12-30', { moq: '50kg' }) },
    alt: null,
    detail: null,
  },
  V03: {
    picks: [{ id: 'ex-f', name: '예시 F 산지유통', type: '산지유통인', price: 2100, source: 'listed', hasEmail: true }],
    requested: ['ex-f'],
    quotes: {},
    alt: null,
    detail: null,
  },
};

interface RecAsk {
  itemId: string;
  at: string;
  decision: SavedRecord['decision'];
  supplierId: string;
  supplierName: string;
  price: number;
  selling: number;
  qty: number;
  target: string;
  condition: string;
  memo: string;
}
// 오래된 것부터: 저장 순서대로 앞에 쌓여요.
const RECS: RecAsk[] = [
  { itemId: 'F01', at: '2026-12-22', decision: 'hold', supplierId: 'ex-b', supplierName: '예시 B 영농조합', price: 12500, selling: 19900, qty: 300, target: '25', condition: '', memo: '첫 등록가로는 목표 마진에 못 미쳐요.' },
  { itemId: 'F01', at: '2026-12-29', decision: 'hold', supplierId: 'ex-a', supplierName: '예시 A 농원', price: 10800, selling: 19900, qty: 300, target: '25', condition: '예시 A 농원 10,000원/kg 이하', memo: '1월 첫 주 견적 다시 받기.' },
  { itemId: 'F05', at: '2026-12-30', decision: 'adopt', supplierId: 'ex-d', supplierName: '예시 D 농장', price: 8700, selling: 15900, qty: 500, target: '20', condition: '', memo: '설 선물 기획전 전 소량 테스트.' },
];

export async function seedIfAsked() {
  if (!new URLSearchParams(window.location.search).has('seed')) return;
  for (const k of Object.keys(localStorage)) if (k.startsWith('fa.review.')) localStorage.removeItem(k);
  for (const [id, f] of Object.entries(FLOWS)) localStorage.setItem(`fa.review.flow.${id}`, JSON.stringify(f));
  localStorage.setItem('fa.mock.login', '1');
  localStorage.setItem('fa.demo', '1'); // 시연 모드: 받은 견적함 예시 회신을 이 브라우저에서만 켜요
  const byItem: Record<string, SavedRecord[]> = {};
  for (const r of RECS) {
    const d = restoreDraft({}, r.itemId);
    d.selling_price.value = String(r.selling);
    d.purchase_price.value = String(r.price);
    d.quantity.value = String(r.qty);
    d.fixed_cost.value = '0';
    let s: SimulationBody['data'] | null = null;
    try {
      s = (await apiPost<SimulationBody>('/simulations', { item_id: r.itemId, assumptions: toAssumptions(d, null, r.target) })).data;
    } catch {
      s = null;
    }
    const quote = FLOWS[r.itemId]?.quotes[r.supplierId] ?? null;
    const rec: SavedRecord = {
      at: r.at, decision: r.decision, supplierId: r.supplierId, supplierName: r.supplierName, price: r.price, quote,
      condition: r.condition, memo: r.memo, selling: String(r.selling), target: r.target,
      commission: d.commission_pct.value, shipping: d.shipping_cost.value, packaging: d.packaging_cost.value,
      netMargin: s?.net_margin_pct ?? null, beQty: s?.break_even_qty ?? null, beRate: s?.break_even_rate_pct ?? null,
    };
    byItem[r.itemId] = [rec, ...(byItem[r.itemId] ?? [])];
    // ① 기준도 마지막 기록 값으로 남겨 둬요: 다시 검토가 '지난 기준을 그대로 불러왔어요'라고 말하니까.
    localStorage.setItem(`fa.review.draft.${r.itemId}`, JSON.stringify(d));
    localStorage.setItem(`fa.review.target.${r.itemId}`, r.target);
  }
  for (const [id, list] of Object.entries(byItem)) localStorage.setItem(`fa.review.records.${id}`, JSON.stringify(list));
  localStorage.setItem('fa.review.fav', JSON.stringify(['F01']));
  const u = new URL(window.location.href);
  u.searchParams.delete('seed');
  window.history.replaceState(null, '', u.toString());
}
