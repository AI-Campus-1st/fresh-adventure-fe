// Words and number formats for 도입 검토 (BS03). Numbers come from the server as they are; these only format them.
import type { CostName, InputName, ReviewPoint, Simulation } from '../../services/api/simulationTypes';

export const INPUT_LABEL: Record<InputName, string> = {
  selling_price: '판매가',
  purchase_price: '매입가',
  quantity: '초도 물량', // 처음 살 양(main #202 12/31 민지·한승·혜인): ①~⑤ 화면과 같은 이름
  fixed_cost: '고정비',
};

export const COST_LABEL: Record<CostName, string> = {
  commission_pct: '수수료',
  shipping_cost: '배송비',
  packaging_cost: '포장비',
  units_per_box: '한 상자 양',
};

/** Items whose base unit is a piece, not kg (BUSINESS_ANALYTICS §5.1: 수박 F02, surveyed per piece by KAMIS). */
const COUNT_ITEMS: ReadonlySet<string> = new Set(['F02']);

/**
 * Starting values of r, S, G, B (BUSINESS_ANALYTICS v0.19 §5.1, main #164·#194·#198, fe #61): 10%, 배송비 5,700원
 * (수박 4,700원), 포장비 1,700원, 10kg (수박 1개). S is the Korea Post counter price for a parcel over 10 kg up to
 * 15 kg (수박: over 7 kg up to 10 kg), G one Korea Post No. 4 box. Starting points the MD changes, not confirmed
 * costs; the server never fills them.
 */
export function costStart(k: CostName, itemId: string | null): string {
  switch (k) {
    case 'commission_pct':
      return '10';
    case 'shipping_cost':
      return itemId && COUNT_ITEMS.has(itemId) ? '4700' : '5700';
    case 'packaging_cost':
      return '1700';
    case 'units_per_box':
      return itemId && COUNT_ITEMS.has(itemId) ? '1' : '10';
  }
}

/** Source choices per input (prototype-v2, fe #30). "내 추정" is sent as `own_estimate`; the rest as the text. */
export const SOURCE_OPTIONS: Record<InputName, string[]> = {
  selling_price: ['경쟁몰 조사', '기존 판매가', '내 추정'],
  purchase_price: ['공급사 견적', '기존 거래 단가', '내 추정'],
  quantity: ['비슷한 상품 실적', '내 추정'],
  fixed_cost: ['견적', '내 추정'],
};

/** Shown in the source select and the folded summary until the MD picks a source (fe #59). */
export const SOURCE_PICK = '출처 선택';

/*
 * 판매가 참고값 wording, BUSINESS_ANALYTICS v0.13 §5.7 as it is. When be sends these sentences in `notes`
 * (§5.8: keys come with the be implementation), read them from there instead.
 */
export const RETAIL_LABEL = '대형마트 등 유통업체 판매가';
const RETAIL_ALWAYS = '매장 판매가예요. 온라인 판매가와 다를 수 있어요.';
/** Items whose KAMIS retail unit is pieces or heads (§5.5.1 Unit table): not comparable with a 1kg selling price. */
const RETAIL_PIECE_ITEMS: ReadonlySet<string> = new Set(['사과', '감귤', '단감', '참외', '복숭아', '배추', '무']);
export const RETAIL_PIECE = '개·포기 단위 가격이라 1kg 판매가와 바로 비교할 수 없어요.';
export const RETAIL_PER_KG = '내가 넣은 무게로 계산한 1kg 가격이에요.';
const RETAIL_GARLIC = '대형마트 판매가는 품종을 나누지 않아요.';

/** "(KAMIS, 2026년 11월)" part: the month of the value. */
export const retailMonth = (ym: string | null | undefined): string => {
  const m = ym ? /^(\d{4})-(\d{2})$/.exec(ym) : null;
  return m ? `KAMIS, ${m[1]}년 ${Number(m[2])}월` : 'KAMIS';
};

/**
 * Price with its unit (§5.5.1): g·kg items come as KRW per kg, 수박 per piece like 판매가, and the seven piece or head
 * items in the KAMIS unit as it is, unit first ("1포기 2,057원").
 */
export function retailPrice(p: number, unit: string | null | undefined, base: Simulation['base_unit']): string {
  if (unit === 'kg') return `${wonK(p)}/kg`;
  if (base === 'count') return `${wonK(p)}/개`;
  return unit ? `${unit} ${wonK(p)}` : wonK(p);
}

/**
 * Sentences shown with a retail price: always one, plus the item's own (§5.7). For the seven piece or head items the
 * sentence depends on whether the server sent a price per kg from the MD's weight (v0.15).
 */
export function retailNotes(itemName: string, perKg: boolean): string[] {
  const out = [RETAIL_ALWAYS];
  if (RETAIL_PIECE_ITEMS.has(itemName)) out.push(perKg ? RETAIL_PER_KG : RETAIL_PIECE);
  if (itemName === '마늘') out.push(RETAIL_GARLIC);
  return out;
}

/** Unit word for the base unit: 수박 is per piece (BUSINESS_ANALYTICS §5). */
export const unitWord = (base: Simulation['base_unit'] | null): string => (base === 'count' ? '개' : 'kg');

const NUM = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
const NUM1 = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Whole number with a real minus sign (DESIGN §6: `−`, not `-`). */
export const num = (v: number): string => (v < 0 ? '−' : '') + NUM.format(Math.abs(v));
export const won = (v: number): string => `${num(v)}원`;
/** Ratios arrive already rounded to one decimal (§5.3); keep that one decimal. */
export const pct = (v: number): string => `${v < 0 ? '−' : ''}${NUM1.format(Math.abs(v))}%`;
/** Big amounts in 만 원 for the ⑤ sales line (Detail2 시안: "이익 124만 원"): 1,240,000 → 124만 원, 556,000 → 55.6만 원.
 * Only rounds the server's amount for display; under 10,000 it stays in 원. */
export const wonMan = (v: number): string => {
  const a = Math.abs(v);
  if (a < 10000) return won(v);
  const m = Math.round(a / 1000) / 10;
  return `${v < 0 ? '−' : ''}${Number.isInteger(m) ? NUM.format(m) : NUM1.format(m)}만 원`;
};
/** K can carry one decimal (5,381.2원, §5.9 T10). */
export const wonK = (v: number): string => `${Number.isInteger(v) ? NUM.format(v) : NUM1.format(v)}원`;

/** 확인할 점 ID → sentence (fe #30, 이선진 표). P1·P7 put the input names first. */
export function pointText(p: ReviewPoint): string {
  const names = p.inputs.map((k) => INPUT_LABEL[k]).join(', ');
  switch (p.id) {
    case 'P1':
      return `${names}: 내 추정이에요`;
    case 'P2':
      return '손익분기 소진율이 70% 이상이에요';
    case 'P3':
      // BUSINESS_ANALYTICS v0.14 §5.4: P3 compares what 1 kg brings in after fees and delivery·packing (이선진 fe #61, 12/23).
      return '수수료와 배송·포장비를 빼고 받는 돈이 매입가 이하예요';
    case 'P4':
      return '모두 팔아도 손익분기에 못 미쳐요';
    case 'P5':
      return '매입가가 도매가와 30% 이상 차이 나요';
    case 'P6':
      return '소싱 등급이 N/A예요';
    case 'P7':
      return `${names}: 확인한 지 30일이 지났어요`;
  }
}
