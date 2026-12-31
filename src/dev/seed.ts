// 시연·화면 사진용 `?seed=1`(주소에 붙였을 때만 실행): 둘러보기·화면 사진용 예시 데이터(도입 검토 기록·요청·견적)를 이 브라우저에 채워요. 업체 이름은 가짜 예시예요.
// 결과 숫자는 지어내지 않고 서버 계산(POST /v1/simulations)으로 받아 넣어요.
import { accountKey, accountPrefix, refreshLogin } from '../features/auth/login';
import { apiPost } from '../services/api/client';
import type { SimulationBody } from '../services/api/simulationTypes';
import type { Flow, Pick, Quote } from '../features/review/flow';
import type { SavedRecord } from '../features/review/RecordStep';
import { restoreDraft, toAssumptions } from '../features/review/useSimulation';
import { DEMO_PRICES, demoSupplier } from './demoSuppliers';

const q = (price: number, on: string, extra: Partial<Quote> = {}): Quote => ({
  price, terms: '부가세 별도, 배송비 포함', moq: '100kg', grade: '특', ship: '주 2회', shelf: '5일', pack: '2kg 상자', promoShare: '', via: '메일', on, ...extra,
});

// ② 목록에 있는 예시 업체는 demoSuppliers.ts의 번호·이름·단가 그대로(②에서 체크된 채로 보여요).
const listed = (itemId: string, id: string): Pick => {
  const s = demoSupplier(id)!;
  return { id, name: s.name, type: s.type, price: DEMO_PRICES[itemId]?.[id] ?? null, source: 'listed', hasEmail: s.hasEmail };
};

const FLOWS: Record<string, Flow> = {
  // 딸기: 판매가 42,900원/kg·목표 마진 25%면 목표 원가 약 27,145원/kg(로컬 be 계산, 비용 시작값). A·B는 목표 원가보다 높고 기존 거래처 C는 낮아요.
  F01: {
    picks: [
      listed('F01', 'S901'),
      listed('F01', 'S902'),
      { id: 'own-c', name: '예시 C 상회', type: '도매', price: 26900, source: 'own', hasEmail: false },
    ],
    requested: ['S901', 'S902'],
    quotes: { S901: q(28500, '2026-12-29') },
    alt: null,
    detail: null,
  },
  F05: {
    picks: [listed('F05', 'S903'), listed('F05', 'S904')],
    requested: ['S903', 'S904'],
    quotes: { S903: q(8700, '2026-12-28', { moq: '200kg', grade: '상', shelf: '7일' }), S904: q(9500, '2026-12-30', { moq: '50kg', terms: '부가세 포함, 배송비 포함' }) },
    alt: null,
    detail: null,
  },
  V03: {
    picks: [listed('V03', 'S905')],
    requested: ['S905'],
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
  { itemId: 'F01', at: '2026-12-22', decision: 'hold', supplierId: 'S902', supplierName: '예시 B 영농조합', price: 30960, selling: 42900, qty: 300, target: '25', condition: '', memo: '첫 등록가로는 목표 마진에 못 미쳐요.' },
  { itemId: 'F01', at: '2026-12-29', decision: 'hold', supplierId: 'S901', supplierName: '예시 A 농원', price: 28500, selling: 42900, qty: 300, target: '25', condition: '예시 A 농원 27,100원/kg 이하', memo: '1월 첫 주 견적 다시 받기.' },
  { itemId: 'F05', at: '2026-12-30', decision: 'adopt', supplierId: 'S903', supplierName: '예시 D 농장', price: 8700, selling: 15900, qty: 500, target: '20', condition: '', memo: '설 선물 기획전 전 소량 테스트.' },
];

export async function seedIfAsked() {
  if (!new URLSearchParams(window.location.search).has('seed')) return;
  // 흐름·기록·즐겨찾기는 계정마다 따로라, 지금 로그인한 계정 칸에 넣어요(로그인 전이면 로그인 전 칸).
  await refreshLogin();
  for (const k of Object.keys(localStorage)) if (k.startsWith('fa.review.')) localStorage.removeItem(k);
  for (const [id, f] of Object.entries(FLOWS)) localStorage.setItem(`${accountPrefix('fa.review.flow.')}${id}`, JSON.stringify(f));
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
  for (const [id, list] of Object.entries(byItem)) localStorage.setItem(`${accountPrefix('fa.review.records.')}${id}`, JSON.stringify(list));
  localStorage.setItem(accountKey('fa.review.fav'), JSON.stringify(['F01']));
  const u = new URL(window.location.href);
  u.searchParams.delete('seed');
  window.history.replaceState(null, '', u.toString());
}
