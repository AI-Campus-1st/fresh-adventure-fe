// 목표 마진 시작값 (1/1 혜인): KAMIS 품목별 유통실태 '유통비용 명세표'의 소매상 칸.
// 우리는 도매에서 사서 소매로 팔아서, 산지 → 도매시장(가락·엄궁 등) → 소매상 경로의 소매상 '이윤 + 감모'를 써요.
// - 이윤: 소매상이 점포비·인건비(간접비)와 감모를 빼고 남기는 몫. 감모: 상하거나 줄어서 못 파는 손실.
//   우리 계산기는 감모를 빼지 않아서, 감모만큼을 목표 마진에 미리 넣어 둬요.
// - 둘 다 소비자가격(소매 판매가) 대비 %. 한 품목에 도매시장 경로가 여럿이면 각각의 중앙값.
// - 출처 PDF: https://www.kamis.or.kr/customer/circulation/domestic/item.do (조사 결과는 다음 해 12월 공개,
//   일부 품목은 2022년부터 격년 조사라 2024년이 최신). 새 계산식은 없어요: 공개 값 두 개를 더할 뿐이에요.
// - 배추·무·감자는 작형마다 값이 달라서, 시세 기준 달에 출하되는 작형을 써요(같은 보고서의 작형별 출하 시기).

export const MARGIN_SOURCE_URL = 'https://www.kamis.or.kr/customer/circulation/domestic/item.do';

export interface MarginRow {
  /** 보고서의 품목 이름 (작형 포함). */
  name: string;
  /** 조사 연도. */
  year: number;
  /** 소매상 이윤 %, 도매시장 경로 중앙값. */
  profit: number;
  /** 소매상 감모 %, 같은 경로 중앙값. */
  loss: number;
  /** 시작값 = 이윤 + 감모, 소수 첫째 자리. */
  pct: number;
  /** 도매시장 경로마다 이윤이 다를 때의 범위. */
  range?: [number, number];
  /** 이 작형을 쓰는 달 (1–12). 작형이 없는 품목은 비워요. */
  months?: number[];
  /** 조사가 없어 다른 품목 값으로 대신한 행 (미나리): 이윤·감모는 없어요. */
  proxy?: boolean;
}

const r = (name: string, year: number, profit: number, loss: number, pct: number, extra: Partial<MarginRow> = {}): MarginRow => ({ name, year, profit, loss, pct, ...extra });

/** 품목 id → 행. 미나리(V02)는 유통실태 조사 품목이 아니라 아래 MARGIN_PROXY로 대신해요. */
export const MARGIN_REF: Record<string, MarginRow[]> = {
  F01: [r('딸기', 2025, 16.4, 2.3, 18.7)],
  F02: [r('수박', 2025, 0.6, 3.1, 3.7, { range: [0.6, 8.8] })],
  F03: [r('참외', 2025, 10.2, 0.3, 10.5)],
  F04: [r('사과', 2025, 5.1, 5.7, 10.8, { range: [5.1, 27.2] })],
  F05: [r('포도', 2024, 15.0, 3.2, 18.2, { range: [12.1, 16.4] })],
  F06: [r('감귤', 2025, 7.65, 3.9, 11.6, { range: [7.6, 7.7] })],
  F07: [r('복숭아', 2024, 2.2, 4.6, 6.8)],
  F08: [r('단감', 2024, 6.6, 4.1, 10.7)],
  // 배추 출하: 1–4월 겨울(월동), 5–7월 봄, 8–10월 여름(고랭지), 11–12월 가을.
  V01: [
    r('겨울배추', 2025, 3.8, 7.1, 10.9, { months: [1, 2, 3, 4] }),
    r('봄배추', 2025, 7.6, 6.6, 14.2, { range: [7.6, 10.6], months: [5, 6, 7] }),
    r('여름배추', 2025, 9.1, 6.6, 15.7, { range: [8.9, 12.0], months: [8, 9, 10] }),
    r('가을배추', 2025, 11.5, 6.4, 17.9, { months: [11, 12] }),
  ],
  // 무 출하(봄무 보고서의 산지 이동): 1–4월·12월 겨울(월동), 5–7월 봄, 8–10월 여름(고랭지), 11월 가을.
  V03: [
    r('겨울무', 2025, 5.1, 4.9, 10.0, { months: [1, 2, 3, 4, 12] }),
    r('봄무', 2025, 5.8, 4.7, 10.5, { months: [5, 6, 7] }),
    r('여름무', 2025, 16.3, 4.2, 20.5, { range: [15.4, 25.0], months: [8, 9, 10] }),
    r('가을무', 2025, 15.8, 7.6, 23.4, { range: [15.8, 15.9], months: [11] }),
  ],
  // 감자 수확: 5–7월 봄, 8–10월 고랭지, 11–4월 가을(2–4월 겨울 작형은 조사가 없어 가을 감자로 봐요).
  V04: [
    r('봄감자', 2025, 22.3, 2.1, 24.4, { range: [22.2, 22.3], months: [5, 6, 7] }),
    r('고랭지감자', 2024, 20.7, 2.1, 22.8, { range: [20.3, 20.7], months: [8, 9, 10] }),
    r('가을감자', 2024, 15.7, 2.3, 18.0, { months: [11, 12, 1, 2, 3, 4] }),
  ],
  V05: [r('양파', 2025, 22.3, 1.7, 24.0, { range: [22.2, 24.6] })],
  V06: [r('대파', 2025, 15.85, 3.35, 19.2, { range: [9.9, 21.8] })],
  V07: [r('깐마늘', 2024, 19.5, 2.0, 21.5, { range: [19.4, 20.6] })],
  V08: [r('건고추', 2025, 14.75, 0.9, 15.7, { range: [14.7, 14.8] })],
};

/**
 * 미나리 (1/1 혜인): KAMIS 유통실태에 미나리·비슷한 잎채소가 없어서(상추는 2012년까지), 조사된 품목·작형 23개
 * 시작값의 중앙값을 대리값으로 써요. 초도 물량 50상자와 같은 방식이에요.
 */
export const MARGIN_PROXY_N = Object.values(MARGIN_REF).flat().length;
export const MARGIN_REF_PROXY: Record<string, MarginRow> = {
  V02: { name: '미나리', year: 2025, profit: NaN, loss: NaN, pct: 15.7, proxy: true },
};

/** 그 품목·달의 시작값 행. 작형 품목은 달로 고르고, 달을 모르면 이번 달로 봐요. */
export function marginStart(itemId: string, ym: string | null | undefined, today = new Date()): MarginRow | null {
  const rows = MARGIN_REF[itemId];
  if (!rows?.length) return MARGIN_REF_PROXY[itemId] ?? null;
  if (rows.length === 1) return rows[0] ?? null;
  const m = ym && /^\d{4}-\d{2}$/.test(ym) ? Number(ym.slice(5)) : today.getMonth() + 1;
  return rows.find((x) => x.months?.includes(m)) ?? rows[0] ?? null;
}

/** 목표 마진이 시작값 그대로인지 기억해요(품목별): MD가 고친 값은 달을 바꿔도 건드리지 않아요. */
const startKey = (itemId: string) => `fa.review.targetStart.${itemId}`;
export function loadTargetStart(itemId: string): string {
  try {
    return localStorage.getItem(startKey(itemId)) ?? '';
  } catch {
    return '';
  }
}
export function saveTargetStart(itemId: string, v: string) {
  try {
    if (v) localStorage.setItem(startKey(itemId), v);
    else localStorage.removeItem(startKey(itemId));
  } catch {
    /* storage blocked */
  }
}

/** 15 → '15.0', 7.65 → '7.65' (표에서 자리 맞추기). */
export const pctText = (x: number) => (Number.isInteger(Math.round(x * 100) / 10) ? x.toFixed(1) : String(x));

// ── 초도 물량 시작값 (1/1 혜인) ──────────────────────────────────────────────────────────────
// 같은 유통비용 명세표(도매시장 경유 경로)의 소매상 운송비 산출 근거에 적힌 '한 번 실어 오는 양'.
// 조사원이 운송비를 나누려고 잡은 한 번 운송량이라 실제 주문 기록은 아니에요. kg·개로 적힌 품목만 써요.
// 그 밖의 품목(1.4톤 트럭 용량·포기·단·상자 무게 모름·판매가의 %로만 적힌 품목, 미나리)은
// '한 상자 양 × QTY_BOXES상자'. QTY_BOXES = 위 품목들의 입고량을 상자(10kg, 수박은 1개)로 바꾼 값의 중앙값
// (40·50·50·50·50·60·60·100·125 → 50).
export const QTY_BOXES = 50;

export interface QtyRow {
  name: string;
  year: number;
  /** 한 번 입고량 (기본 단위: kg, 수박은 개). */
  qty: number;
  /** 보고서에 적힌 그대로. */
  basis: string;
  months?: number[];
}
const q = (name: string, year: number, qty: number, basis: string, months?: number[]): QtyRow => ({ name, year, qty, basis, ...(months ? { months } : {}) });

export const QTY_REF: Record<string, QtyRow[]> = {
  F02: [q('수박', 2025, 50, '30,000원/50개')],
  F04: [q('사과', 2025, 500, '30,000원/500kg')],
  F05: [q('포도', 2024, 1250, '60,000원/1,250kg')],
  F06: [q('감귤', 2025, 500, '25,000원/500kg')],
  F07: [q('복숭아', 2024, 400, '100박스/20,000원/4kg')],
  F08: [q('단감', 2024, 600, '30,000원/600kg')],
  // 가을감자(11–4월)는 '30상자'라 상자 무게를 몰라서 상자 기준으로 가요.
  V04: [q('봄감자', 2025, 600, '35,000원÷600kg(30상자×20kg)', [5, 6, 7]), q('고랭지감자', 2024, 1000, '70,000원(1톤 트럭)÷(20kg×50상자)', [8, 9, 10])],
  V05: [q('양파', 2025, 500, '30,000원/500kg')],
};

export type QtyStart = { kind: 'kamis'; value: number; row: QtyRow } | { kind: 'box'; value: number; box: number };

/** 그 품목·달의 초도 물량 시작값. 한 상자 양이 비었거나 숫자가 아니면 상자 기준은 없어요. */
export function qtyStart(itemId: string, ym: string | null | undefined, boxValue: string, today = new Date()): QtyStart | null {
  const rows = QTY_REF[itemId] ?? [];
  const m = ym && /^\d{4}-\d{2}$/.test(ym) ? Number(ym.slice(5)) : today.getMonth() + 1;
  const row = rows.length === 1 ? rows[0] : rows.find((x) => x.months?.includes(m));
  if (row) return { kind: 'kamis', value: row.qty, row };
  const box = Number(boxValue);
  return Number.isFinite(box) && box > 0 ? { kind: 'box', value: Math.round(box * QTY_BOXES * 10) / 10, box } : null;
}


// ---- 판매가 시작값: 도매가 × 도매가 대비 소매가 배수(마크업) (1/1 혜인: 화면에는 '도매가의 몇 배'로, '마크업'은 안 써요) ----
// KAMIS 대형마트 가격이 개·포기 단위인 7개 품목(참외·사과·감귤·복숭아·단감·배추·무)은 1kg 판매가로 바로 쓸 수 없어요.
// 1개 무게를 추정하면 사과·배추는 판매가가 도매가보다 낮게 나와서(대형마트 사과 1개가 도매 상품 사과 1개보다 싸요),
// 목표 마진과 같은 유통실태 명세표(도매시장 경유 경로)의 '소매상 판매가격 ÷ 도매 경락가격'을 기준 달 도매가에 곱해요.
// 경로가 여럿이면 중앙값. 배추·무는 작형별(달은 목표 마진과 같아요). 1개 무게 칸은 fe #61대로 참고용이에요.
export interface MarkupRow {
  name: string;
  year: number;
  /** 도매 경락가격 (명세표 단위 그대로: 원/kg, 배추 원/포기, 무 원/개·원/단). */
  auction: number;
  /** 소매상 판매가격 (같은 단위). */
  sell: number;
  /** sell ÷ auction, 경로 중앙값, 소수 셋째 자리. */
  markup: number;
  months?: number[];
}
const mk = (name: string, year: number, auction: number, sell: number, markup: number, months?: number[]): MarkupRow => ({
  name,
  year,
  auction,
  sell,
  markup,
  ...(months ? { months } : {}),
});

export const MARKUP_REF: Record<string, MarkupRow[]> = {
  F03: [mk('참외', 2025, 1562.6, 2353.4, 1.506)],
  F04: [mk('사과', 2025, 6250.3, 8563.2, 1.37)],
  F06: [mk('감귤', 2025, 3252.9, 4858.8, 1.494)],
  F07: [mk('복숭아', 2024, 4398.3, 6336.5, 1.441)],
  F08: [mk('단감', 2024, 2702.0, 4160.0, 1.54)],
  V01: [
    mk('겨울배추', 2025, 4445.7, 6292.0, 1.415, [1, 2, 3, 4]),
    mk('봄배추', 2025, 2338.3, 3798.0, 1.624, [5, 6, 7]),
    mk('여름배추', 2025, 4137.0, 6566.5, 1.587, [8, 9, 10]),
    mk('가을배추', 2025, 2954.3, 4742.0, 1.605, [11, 12]),
  ],
  V03: [
    mk('겨울무', 2025, 2310.3, 3134.0, 1.357, [1, 2, 3, 4, 12]),
    mk('봄무', 2025, 1312.5, 1972.8, 1.503, [5, 6, 7]),
    mk('여름무', 2025, 1298.0, 2110.0, 1.626, [8, 9, 10]),
    mk('가을무', 2025, 5873.5, 11240.0, 1.914, [11]),
  ],
};

/** 그 품목·달의 도매가 대비 소매가 배수. 7개 품목이 아니면 null. */
export function markupStart(itemId: string, ym: string | null | undefined, today = new Date()): MarkupRow | null {
  const rows = MARKUP_REF[itemId] ?? [];
  const m = ym && /^\d{4}-\d{2}$/.test(ym) ? Number(ym.slice(5)) : today.getMonth() + 1;
  return (rows.length === 1 ? rows[0] : rows.find((x) => x.months?.includes(m))) ?? null;
}

// ---- 행사 계획 시작값 (1/1 혜인): '행사 계획'을 열면 채우고 MD가 고쳐요 ----
// 행사가 = 정가 × (1 − 11번가 같은 품목 할인 중간값). 11번가 값은 저장하지 않아 숫자를 문서에 남기지 않아요.
// 행사 광고비 = 행사가 × 초도 물량 × 온라인쇼핑몰 판매촉진비 비중(공정위 2025년 대규모유통업체 실태조사, 2026-12-30 발표:
// 광고·쿠폰·가격할인·사은품, 거래액 대비). 천 원 단위로 반올림.
export const PROMO_AD_PCT = 5.94;
export function promoStart(selling: number | null, discountMedian: number | null): number | null {
  if (selling === null || !(selling > 0) || discountMedian === null || !(discountMedian > 0) || discountMedian >= 100) return null;
  return Math.round(selling * (1 - discountMedian / 100));
}
export function adStart(promoPrice: number | null, quantity: number | null): number | null {
  if (promoPrice === null || !(promoPrice > 0) || quantity === null || !(quantity > 0)) return null;
  return Math.round((promoPrice * quantity * PROMO_AD_PCT) / 100 / 1000) * 1000;
}
