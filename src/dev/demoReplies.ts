// 시연용: 받은 견적함 예시 회신(12/31 혜인). 실제 공급사에 시연 메일을 보내지 않으려고 만든 가짜 글이에요. 화면에 '시연용 예시' 표시가 붙어요.
// 업체는 '예시 ○' 이름만 써요(실제 업체 이름 금지). [④에 넣기]는 글을 ④의 붙여 넣기 칸으로 넘기고, 칸은 parseQuote(규칙)로 채운 뒤 MD가 확인해 저장해요.
// 예시 F는 일부러 회신 없음(회신 기다림 상태를 보여 주려고).
// 실제 서비스는 메일을 읽거나 회신을 저장하지 않아요(기획안 v5.6 4-9).

import type { Flow, Pick, Quote } from '../features/review/flow';
import { addPick } from '../features/review/flow';
import { accountPrefix } from '../features/auth/login';
import { DEMO_PRICES, demoSupplier } from './demoSuppliers';

export interface DemoReply {
  on: string;
  via: string;
  price: number;
  vat: string;
  delivery: string;
  moq: string;
  grade: string;
  ship: string;
  shelf: string;
  pack: string;
  valid: string;
  extra?: string;
}

const R: Record<string, DemoReply> = {
  S901: { on: '2026-12-29', via: '메일', price: 28500, vat: '부가세 별도', delivery: '배송비 포함', moq: '100kg', grade: '특 (25~30g)', ship: '주 2회, 주문 다음 날 출고', shelf: '수확 후 5일', pack: '2kg 상자', valid: '1월 10일까지' },
  S902: { on: '2026-12-30', via: '메일', price: 29500, vat: '부가세 별도', delivery: '배송비 별도(상자당 3,000원)', moq: '150kg', grade: '특 (30g 이상)', ship: '주 3회', shelf: '수확 후 5일', pack: '2kg 상자', valid: '1월 15일까지', extra: '판촉비 분담은 물량 보고 따로 말씀 나누고 싶습니다.' },
  S903: { on: '2026-12-28', via: '메일', price: 8700, vat: '부가세 별도', delivery: '배송비 포함', moq: '200kg', grade: '상', ship: '주 2회', shelf: '7일', pack: '2kg 상자', valid: '1월 8일까지' },
  S904: { on: '2026-12-30', via: '메일', price: 9500, vat: '부가세 포함', delivery: '배송비 포함', moq: '50kg', grade: '특', ship: '주 2회', shelf: '5일', pack: '2kg 상자', valid: '1월 12일까지' },
};

/** 시연 모드: 주소에 `?seed=1`을 붙여 연 브라우저에서만 켜져요(seed.ts가 표시를 남겨요). 실제 사용자에게는 예시 회신이 안 보여요(fe #94 선진 리뷰). */
export const DEMO_KEY = 'fa.demo';
export function demoOn(): boolean {
  try {
    return localStorage.getItem(DEMO_KEY) === '1';
  } catch {
    return false;
  }
}

export function demoReply(supplierId: string): DemoReply | null {
  if (!demoOn()) return null;
  return R[supplierId] ?? null;
}

export function replyText(supplier: string, item: string, u: string, r: DemoReply): { subject: string; body: string } {
  return {
    subject: `Re: [${item}] 견적 요청드립니다`,
    body: [
      `안녕하세요, ${supplier}입니다.`,
      `문의하신 ${item} 견적 보내 드립니다.`,
      '',
      `- 단가: ${r.price.toLocaleString('ko-KR')}원/${u} (${r.vat}, ${r.delivery})`,
      `- 최소 주문: ${r.moq}`,
      `- 등급·크기: ${r.grade}`,
      `- 출고: ${r.ship}`,
      `- 유통기한: ${r.shelf}`,
      `- 포장: ${r.pack}`,
      `- 견적 유효: ${r.valid}`,
      ...(r.extra ? ['', r.extra] : []),
      '',
      '감사합니다.',
    ].join('\n'),
  };
}

// 12/31 혜인: 시연 모드에서는 내 브라우저에 예시 업체가 없어도 견적함에서 예시 회신을 볼 수 있게, 회신이 있는 예시 업체를 함께 보여 줘요.
// [④에 넣기]를 누를 때만 그 품목의 공급사 목록에 예시 업체를 더해요(④에서 칸을 고를 수 있게).

const pickOf = (itemId: string, id: string): Pick => {
  const s = demoSupplier(id)!;
  return { id, name: s.name, type: s.type, price: DEMO_PRICES[itemId]?.[id] ?? null, source: 'listed', hasEmail: s.hasEmail };
};
const DEMO_PICKS: Array<{ itemId: string; pick: Pick }> = [
  { itemId: 'F01', pick: pickOf('F01', 'S902') },
  { itemId: 'F01', pick: pickOf('F01', 'S901') },
  { itemId: 'F05', pick: pickOf('F05', 'S904') },
  { itemId: 'F05', pick: pickOf('F05', 'S903') },
];

export function withDemoRows<T extends { itemId: string; pick: Pick; quote: Quote | null }>(rows: T[]): Array<T | { itemId: string; pick: Pick; quote: null }> {
  if (!demoOn()) return rows;
  const have = new Set(rows.map((r) => `${r.itemId}-${r.pick.id}`));
  const extra = DEMO_PICKS.filter((d) => !have.has(`${d.itemId}-${d.pick.id}`)).map((d) => ({ ...d, quote: null }));
  return [...rows, ...extra];
}

export function addDemoPick(itemId: string, pick: Pick): void {
  if (!demoReply(pick.id)) return;
  const k = `${accountPrefix('fa.review.flow.')}${itemId}`;
  try {
    const raw = localStorage.getItem(k);
    const f: Flow = { picks: [], requested: [], quotes: {}, alt: null, detail: null, ...(raw ? (JSON.parse(raw) as Partial<Flow>) : {}) };
    const picks = f.picks.some((p) => p.id === pick.id) ? f.picks : addPick(f.picks, pick);
    const requested = f.requested.includes(pick.id) ? f.requested : [...f.requested, pick.id];
    localStorage.setItem(k, JSON.stringify({ ...f, picks, requested }));
  } catch {
    /* storage blocked */
  }
}
