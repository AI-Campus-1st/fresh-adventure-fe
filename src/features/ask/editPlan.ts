// 사이드 패널에서 말로 도입 검토 입력값 바꾸기 (1/1 혜인, 멘토 12/31 "대화로 판매가 수정" · 결정 1번 [적용] 버튼).
// AI 없이 규칙으로 읽어요: '칸 이름 + 숫자'(판매가 45,000원으로), 상대값(3,000원 올려, 10% 내려, 두 배로).
// 바로 바꾸지 않고 제안만 만들어요. 말이 안 되는 값은 이유와 함께 막아요(기본 규칙; 손해율 경고·차단 기준은 선진 6.2).
import type { AssumptionName } from '../../services/api/simulationTypes';
import { josa } from './askPlan';

/** 바꿀 수 있는 칸. 'target'은 목표 마진(draft 밖, % 입력). */
export type EditField = AssumptionName | 'target';

export const FIELD_NAME: Record<EditField, string> = {
  selling_price: '판매가',
  purchase_price: '매입가',
  quantity: '물량',
  target: '목표 마진',
  commission_pct: '수수료',
  shipping_cost: '배송비',
  packaging_cost: '포장비',
  units_per_box: '한 상자 양',
  fixed_cost: '고정비',
};

// 긴 말부터: '목표 마진'이 '마진'보다, '판매가'가 '판매'보다 먼저.
const FIELD_WORDS: Array<[RegExp, EditField]> = [
  [/목표\s*마진|마진\s*목표|목표\s*이익률|마진율?/, 'target'],
  [/판매\s*가격|판매가|정가|파는\s*값|팔\s*가격/, 'selling_price'],
  [/매입\s*가격|매입\s*단가|매입가|사는\s*값|구매가/, 'purchase_price'],
  [/초도\s*물량|물량|수량|발주량|주문량/, 'quantity'],
  [/수수료/, 'commission_pct'],
  [/배송비|택배비/, 'shipping_cost'],
  [/포장비/, 'packaging_cost'],
  [/한\s*상자\s*(양|무게|당)?|상자\s*(양|무게)|박스\s*(양|무게)?/, 'units_per_box'],
  [/고정비/, 'fixed_cost'],
];

const PCT_FIELDS: readonly EditField[] = ['target', 'commission_pct'];
export const isPct = (f: EditField) => PCT_FIELDS.includes(f);

export type EditOp = { kind: 'set'; n: number } | { kind: 'add'; n: number } | { kind: 'rate'; n: number } | { kind: 'mul'; n: number };
export type EditAsk = { field: EditField; op: EditOp } | { field: EditField; recommend: true };

/** '4만 5천', '4.5만', '45,000', '3천' → 숫자. 없으면 null. */
export function koNumber(s: string): number | null {
  const t = s.replace(/,/g, '');
  const m = /(\d+(?:\.\d+)?)\s*(억|만|천|백)?(?:\s*(\d+(?:\.\d+)?)\s*(천|백))?(?:\s*(\d+))?/.exec(t);
  if (!m) return null;
  const unit: Record<string, number> = { 억: 1e8, 만: 1e4, 천: 1e3, 백: 100 };
  let n = Number(m[1]) * (m[2] ? unit[m[2]]! : 1);
  if (m[3] && m[4]) n += Number(m[3]) * unit[m[4]]!;
  if (m[5] && m[2]) n += Number(m[5]);
  return Number.isFinite(n) ? n : null;
}

const UP = /올려|올리|인상|높여|높이|늘려|늘리|더해|추가|플러스|\+/;
const DOWN = /내려|내리|인하|낮춰|낮추|줄여|줄이|빼|깎|할인|마이너스|-/;
const TIMES: Array<[RegExp, number]> = [
  [/두\s*배|2\s*배/, 2],
  [/세\s*배|3\s*배/, 3],
  [/절반|반으로|반만/, 0.5],
];

/**
 * 말 → 바꿀 칸과 방법. 칸 이름이 없거나 숫자·배수·추천 말이 없으면 null(일반 질문으로 가요).
 * 추천('판매가 추천해 줘', '판매가 얼마가 좋아?')은 `{ recommend: true }`.
 */
export function parseEdit(text: string): EditAsk | null {
  const hit = FIELD_WORDS.find(([re]) => re.test(text));
  if (!hit) return null;
  const field = hit[1];
  const rest = text.replace(hit[0], ' ');
  if (/추천|얼마가\s*좋|얼마로\s*(하|할|해)|적당/.test(rest) && !/\d/.test(rest)) return { field, recommend: true };
  for (const [re, n] of TIMES) if (re.test(rest)) return { field, op: { kind: 'mul', n } };
  const n = koNumber(rest);
  if (n === null) return null;
  const up = UP.test(rest);
  const down = DOWN.test(rest.replace(/^\s*-\s*\d/, ''));
  const rel = up || down;
  const signed = down && !up ? -n : n;
  // '10% 올려'는 원 칸이면 비율, % 칸(목표 마진·수수료)이면 %p로 더해요.
  if (rel && /%|퍼센트|프로/.test(rest) && !isPct(field)) return { field, op: { kind: 'rate', n: signed } };
  if (rel) return { field, op: { kind: 'add', n: signed } };
  // '-500원'처럼 음수로 쓴 값도 그대로 받아서 아래 규칙이 막아요.
  const neg = /(^|[^0-9])-\s*\d/.test(rest);
  return { field, op: { kind: 'set', n: neg ? -n : n } };
}

/** 지금 값에 방법을 적용한 새 값. 원은 정수로, %는 소수 한 자리까지. 지금 값이 없으면 상대값은 못 해요(null). */
export function applyOp(field: EditField, cur: number | null, op: EditOp): number | null {
  let v: number;
  if (op.kind === 'set') v = op.n;
  else if (cur === null) return null;
  else if (op.kind === 'add') v = cur + op.n;
  else if (op.kind === 'rate') v = cur * (1 + op.n / 100);
  else v = cur * op.n;
  return isPct(field) ? Math.round(v * 10) / 10 : Math.round(v);
}

/** 기본 규칙으로 막기. 괜찮으면 null, 아니면 이유. (손해율·비정상 가격 차단 기준은 선진 6.2가 정하면 더해요.) */
export function rejectReason(field: EditField, v: number): string | null {
  if (!Number.isFinite(v)) return '숫자로 읽지 못했어요.';
  if (field === 'target') return v <= 0 || v >= 100 ? '목표 마진은 0%보다 크고 100%보다 작아야 해요.' : null;
  if (field === 'commission_pct') return v < 0 || v >= 100 ? '수수료는 0% 이상, 100% 미만이어야 해요.' : null;
  if (field === 'shipping_cost' || field === 'packaging_cost' || field === 'fixed_cost') return v < 0 ? `${josa(FIELD_NAME[field], '은', '는')} 0원보다 적을 수 없어요.` : null;
  return v <= 0 ? `${josa(FIELD_NAME[field], '은', '는')} 0보다 커야 해요.` : null;
}
