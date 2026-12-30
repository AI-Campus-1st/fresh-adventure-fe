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

/** '12,000원/kg' → 12000. 원 앞의 첫 숫자를 써요. '1만 2천원' 같은 글은 읽지 않아요(칸을 비워 둬요). */
export function readPrice(v: string): number | null {
  const m = v.match(/([\d][\d,]*)\s*원/) ?? v.match(/^([\d][\d,]*)\b/);
  if (!m) return null;
  const n = Number((m[1] ?? '').replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function parseQuote(text: string): Partial<Record<ParsedKey, string>> {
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
          const n = readPrice(value);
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
  // '이름: 값' 줄이 없을 때만: 글 안의 첫 'n원/kg' 같은 값을 단가로
  if (out.price === undefined) {
    const m = text.match(/([\d][\d,]*)\s*원\s*\/\s*(kg|㎏|개|상자|박스)/i);
    if (m?.[1]) out.price = m[1].replace(/,/g, '');
  }
  if (out.promoShare === undefined && extra.length) out.promoShare = extra[0];
  // 이름 줄이 없을 때: 글 안의 '부가세 별도/포함', '배송비 별도/포함'을 모아요
  if (out.terms === undefined) {
    const hits = text.match(/(부가세|vat|배송비|택배비|운임)\s*(별도|포함|미포함|무료)/gi);
    if (hits?.length) out.terms = [...new Set(hits)].join(', ');
  }
  return out;
}
