// Words and number formats for 도입 검토 (BS03). Numbers come from the server as they are; these only format them.
import type { CostName, InputName, ReviewPoint, Simulation } from '../../services/api/simulationTypes';

export const INPUT_LABEL: Record<InputName, string> = {
  selling_price: '판매가',
  purchase_price: '매입가',
  quantity: '예상 판매량',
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
 * Starting values of r, S, G, B (BUSINESS_ANALYTICS v0.14 §5.1, main #164, fe #61): 10%, 3,000원, 1,000원, 10kg
 * (수박 1개). Starting points the MD changes, not confirmed costs; the server never fills them.
 */
export function costStart(k: CostName, itemId: string | null): string {
  switch (k) {
    case 'commission_pct':
      return '10';
    case 'shipping_cost':
      return '3000';
    case 'packaging_cost':
      return '1000';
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

/** Unit word for the base unit: 수박 is per piece (BUSINESS_ANALYTICS §5). */
export const unitWord = (base: Simulation['base_unit'] | null): string => (base === 'count' ? '개' : 'kg');

const NUM = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
const NUM1 = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Whole number with a real minus sign (DESIGN §6: `−`, not `-`). */
export const num = (v: number): string => (v < 0 ? '−' : '') + NUM.format(Math.abs(v));
export const won = (v: number): string => `${num(v)}원`;
/** Ratios arrive already rounded to one decimal (§5.3); keep that one decimal. */
export const pct = (v: number): string => `${v < 0 ? '−' : ''}${NUM1.format(Math.abs(v))}%`;
/** K can carry one decimal (5,381.2원, §5.9 T10). */
export const wonK = (v: number): string => `${Number.isInteger(v) ? NUM.format(v) : NUM1.format(v)}원`;

/** 확인할 점 ID → sentence (fe #30, 이선진 표). P1·P7 put the input names first. */
export function pointText(p: ReviewPoint): string {
  const names = p.inputs.map((k) => INPUT_LABEL[k]).join(', ');
  switch (p.id) {
    case 'P1':
      return `${names}: 내 추정이에요`;
    case 'P2':
      return '손익분기 판매율이 70% 이상이에요';
    case 'P3':
      return '판매가가 매입가 이하예요';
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
