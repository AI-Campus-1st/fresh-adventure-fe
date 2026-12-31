// 12/31 혜인: 회신 글 붙여 넣기 → 견적 칸 미리 채우기. 브라우저 안에서 규칙으로만 읽어요(LLM·서버로 보내지 않음, 저장 안 함).
// 견적 요청서가 항목을 정해 묻기 때문에 '- 단가: 12,000원/kg'처럼 '이름: 값' 줄을 찾아요. 못 찾은 칸은 비워 두고 MD가 확인해 저장해요.

export type ParsedKey = 'price' | 'terms' | 'moq' | 'grade' | 'ship' | 'shelf' | 'pack' | 'promoShare';

export const PARSE_LABEL: Record<ParsedKey, string> = {
  price: '견적 단가',
  terms: '가격 조건',
  moq: 'MOQ',
  grade: '등급·크기',
  ship: '수확·출고',
  shelf: '유통기한',
  pack: '포장·입고',
  promoShare: '판촉비 분담',
};

// 줄 머리 이름 → 칸. 앞에 있을수록 먼저 맞춰 봐요('최소 주문'이 '주문'보다 먼저).
const LABELS: Array<[RegExp, ParsedKey]> = [
  [/^(가격\s*조건|부가세|vat|배송비|운임|택배비|운송비)/i, 'terms'],
  [/^(견적\s*)?(단가|가격|공급가|납품가|견적가)/, 'price'],
  [/^(moq|최소\s*(주문|발주|수량|물량)?)/i, 'moq'],
  [/^(등급|크기|규격|사이즈|품위)/, 'grade'],
  [/^(출고|납품|공급\s*가능|수확|배송\s*(일|주기|가능))/, 'ship'],
  [/^(유통\s*기한|소비\s*기한|보관\s*기간|선도)/, 'shelf'],
  [/^(포장|입고|박스|상자)/, 'pack'],
  [/^(판촉|행사\s*비|프로모션)/, 'promoShare'],
];

const clean = (line: string) => line.replace(/^\s*([-*•·▶■□○●]|\d+[.)])\s*/, '').trim();

export type QuoteUnit = 'kg' | 'count';

// 한 단위 값으로 볼 분모: kg 품목은 '원/kg', 수박처럼 개로 파는 품목은 '원/개'. '1kg', '1개'도 같아요.
const PER: Record<QuoteUnit, RegExp> = { kg: /^1?\s*(kg|㎏|킬로)$/i, count: /^1?\s*개$/ };
// 'n원' 하나와 그 뒤의 분모(단위 낱말만: '/kg에'는 'kg', '/2kg 상자'는 '2kg 상자')를 찾아요.
const PRICE_RE = /(\d[\d,]*(?:\.\d+)?)\s*(만|천)?\s*원(?:\s*\/\s*([\d.]*\s*(?:kg|㎏|킬로|개|상자|박스|봉|팩|단|포기|[a-z]+)(?:\s*(?:상자|박스|봉|팩))?))?/gi;

/**
 * '12,000원/kg' → 12000. **값이 '원/kg'(수박은 '원/개') 하나일 때만** 읽어요. 아래는 칸을 비워 두고 MD가 넣어요
 * (fe #94 리뷰, 선진·민지): 상자 값('24,000원/2kg 상자', '32,000원/상자'), 범위('10,000~12,000원/kg'),
 * '천·만' 단위('12.5천원/kg', '1만 2천원'), 분모 없는 값('12,000원'), 값이 둘 이상인 글.
 */
export function readPrice(v: string, unit: QuoteUnit = 'kg'): number | null {
  if (/\d[\d,.]*\s*(만|천)?\s*원?\s*[~～〜\-–—]\s*\d[\d,.]*\s*(만|천)?\s*원/.test(v)) return null; // 금액 범위
  // 괄호 안 금액은 부대 조건이에요('(배송비 별도, 상자당 3,000원)'): 가격 조건 칸으로 따로 읽어서 단가 후보에서 빼요(12/31 시연 화면 확인).
  let bare = v;
  for (let prev = ''; prev !== bare; ) [prev, bare] = [bare, bare.replace(/\([^()]*\)/g, ' ')];
  // 괄호 안에도 같은 단위 단가가 있으면('(대과 13,000원/kg)') 어느 값인지 몰라 비워요.
  if ([...v.matchAll(PRICE_RE)].filter((h) => PER[unit].test((h[3] ?? '').trim())).length > 1) return null;
  const hits = [...bare.matchAll(PRICE_RE)];
  if (hits.length !== 1) return null;
  const [, num = '', mult, per = ''] = hits[0]!;
  if (mult || num.includes('.') || !PER[unit].test(per.trim())) return null;
  const n = Number(num.replace(/,/g, ''));
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function parseQuote(text: string, unit: QuoteUnit = 'kg'): Partial<Record<ParsedKey, string>> {
  const out: Partial<Record<ParsedKey, string>> = {};
  const extra: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = clean(raw);
    if (!line) continue;
    const m = line.match(/^([^:：]{1,14})[:：]\s*(.+)$/);
    if (m) {
      const name = m[1] ?? '';
      const value = m[2] ?? '';
      const hit = LABELS.find(([re]) => re.test(name.trim()));
      if (hit && hit[1] === 'terms') {
        // 부가세·배송비 줄은 여러 개일 수 있어 이어 붙여요: '부가세: 별도' → '부가세 별도'
        const t = /^(가격\s*조건)/.test(name.trim()) ? value.trim() : `${name.trim()} ${value.trim()}`;
        out.terms = out.terms ? `${out.terms}, ${t}` : t;
        continue;
      }
      if (hit && out[hit[1]] === undefined) {
        const k = hit[1];
        if (k === 'price') {
          const n = readPrice(value, unit);
          if (n !== null) out.price = String(n);
          // 단가 줄 괄호 안 → 가격 조건: '12,000원/kg (부가세 별도, 배송비 포함)'
          const paren = value.match(/\((.*)\)\s*$/);
          if (paren?.[1]) out.terms = out.terms ? `${paren[1].trim()}, ${out.terms}` : paren[1].trim();
        } else {
          out[k] = value.trim();
        }
        continue;
      }
    }
    if (/판촉|행사\s*비/.test(line)) extra.push(line);
  }
  // 단가 줄이 없을 때만: 글 전체에 'n원/kg'(수박 'n원/개') 값이 하나뿐이면 단가로. 둘 이상이면 비워 둬요.
  const hasPriceLine = text.split(/\r?\n/).some((raw) => /^(견적\s*)?(단가|가격|공급가|납품가|견적가)\s*[:：]/.test(clean(raw)));
  if (out.price === undefined && !hasPriceLine) {
    const n = readPrice(text, unit);
    if (n !== null) out.price = String(n);
  }
  if (out.promoShare === undefined && extra.length) out.promoShare = extra[0];
  // 이름 줄이 없을 때: 글 안의 '부가세 별도/포함', '배송비 별도/포함'을 모아요
  if (out.terms === undefined) {
    const hits = text.match(/(부가세|vat|배송비|택배비|운임)\s*(별도|포함|미포함|무료)/gi);
    if (hits?.length) out.terms = [...new Set(hits)].join(', ');
  }
  return out;
}
