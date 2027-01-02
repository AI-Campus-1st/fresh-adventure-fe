import { describe, expect, it } from 'vitest';
import { MARGIN_REF, marginStart, QTY_BOXES, QTY_REF, qtyStart, MARKUP_REF, markupStart, adStart, PROMO_AD_PCT, promoStart } from '../../../src/features/review/marginRef';

// 1/1 혜인: 목표 마진 시작값 = KAMIS 유통실태 소매상 이윤 + 감모.
describe('MARGIN_REF', () => {
  it('시작값은 이윤 + 감모를 소수 첫째 자리로 반올림한 값이에요', () => {
    for (const x of Object.values(MARGIN_REF).flat()) {
      expect(x.pct).toBe(Math.round((x.profit + x.loss) * 10 + 1e-9) / 10);
    }
  });
  it('작형 품목은 열두 달이 빠짐없이 한 작형에 들어가요', () => {
    for (const id of ['V01', 'V03', 'V04']) {
      const months = (MARGIN_REF[id] ?? []).flatMap((x) => x.months ?? []).sort((a, b) => a - b);
      expect(months).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    }
  });
  it('미나리는 조사 품목 시작값의 중앙값(대리값)', () => {
    const all = Object.values(MARGIN_REF)
      .flat()
      .map((x) => x.pct)
      .sort((a, b) => a - b);
    expect(all).toHaveLength(23);
    expect(marginStart('V02', '2026-11')).toMatchObject({ pct: all[11], proxy: true });
  });
});

describe('marginStart', () => {
  it('작형 품목은 시세 기준 달로 골라요', () => {
    expect(marginStart('V01', '2026-11')?.name).toBe('가을배추');
    expect(marginStart('V01', '2026-02')?.name).toBe('겨울배추');
    expect(marginStart('V03', '2026-12')?.name).toBe('겨울무');
    expect(marginStart('V04', '2026-09')?.name).toBe('고랭지감자');
  });
  it('달을 모르면 이번 달로 봐요', () => {
    expect(marginStart('V01', null, new Date(2027, 5, 1))?.name).toBe('봄배추');
  });
  it('작형이 없는 품목은 그대로', () => {
    expect(marginStart('F01', '2026-03')?.pct).toBe(18.7);
  });
});

describe('qtyStart (초도 물량 시작값)', () => {
  it('KAMIS 소매상 한 번 입고량이 있으면 그 값', () => {
    expect(qtyStart('F04', '2026-11', '10')).toMatchObject({ kind: 'kamis', value: 500 });
    expect(qtyStart('F02', null, '1')).toMatchObject({ kind: 'kamis', value: 50 });
  });
  it('감자는 달로 작형을 고르고, 가을감자 달은 상자 기준', () => {
    expect(qtyStart('V04', '2026-09', '10')).toMatchObject({ kind: 'kamis', value: 1000 });
    expect(qtyStart('V04', '2026-12', '10')).toMatchObject({ kind: 'box', value: 10 * QTY_BOXES });
  });
  it('없는 품목은 한 상자 양 × 50상자, 한 상자 양이 비면 없음', () => {
    expect(qtyStart('F01', '2026-11', '10')).toEqual({ kind: 'box', value: 500, box: 10 });
    expect(qtyStart('V02', '2026-11', '2.5')).toEqual({ kind: 'box', value: 125, box: 2.5 });
    expect(qtyStart('F01', '2026-11', '')).toBeNull();
  });
  it('50상자는 KAMIS 품목 입고량을 상자로 바꾼 값의 중앙값', () => {
    const boxes = Object.values(QTY_REF)
      .flat()
      .map((x) => (x.name === '수박' ? x.qty : x.qty / 10))
      .sort((a, b) => a - b);
    expect(boxes[Math.floor(boxes.length / 2)]).toBe(QTY_BOXES);
  });
});

// 1/1 혜인: 개·포기 단위 7개 품목의 판매가 시작값 = 도매가 × 유통실태 소매 마크업(소매상 판매가격 ÷ 도매 경락가격).
describe('MARKUP_REF', () => {
  it('KAMIS 대형마트 가격이 개·포기 단위인 7개 품목이에요', () => {
    expect(Object.keys(MARKUP_REF).sort()).toEqual(['F03', 'F04', 'F06', 'F07', 'F08', 'V01', 'V03']);
  });
  it('마크업은 판매가격 ÷ 경락가격을 소수 셋째 자리로 반올림한 값이에요 (경로 값이 다 같은 품목)', () => {
    for (const x of Object.values(MARKUP_REF).flat()) {
      expect(x.markup).toBe(Math.round((x.sell / x.auction) * 1000) / 1000);
      expect(x.markup).toBeGreaterThan(1);
    }
  });
  it('작형 품목은 열두 달이 빠짐없이 한 작형에 들어가고, 달은 목표 마진과 같아요', () => {
    for (const id of ['V01', 'V03']) {
      const rows = MARKUP_REF[id] ?? [];
      expect(rows.flatMap((x) => x.months ?? []).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      for (const x of rows) expect(MARGIN_REF[id]?.find((m) => m.name === x.name)?.months).toEqual(x.months);
    }
  });
  it('markupStart는 카드 달로 골라요', () => {
    expect(markupStart('V01', '2026-11')?.name).toBe('가을배추');
    expect(markupStart('V03', '2026-12')?.name).toBe('겨울무');
    expect(markupStart('F04', '2026-11')?.markup).toBe(1.37);
    expect(markupStart('F01', '2026-11')).toBeNull();
  });
});

// 1/1 혜인: 행사 계획을 열면 채우는 시작값.
describe('promoStart · adStart', () => {
  it('행사가 = 정가 × (1 − 11번가 할인 중간값)', () => {
    expect(promoStart(7372, 15)).toBe(6266);
    expect(promoStart(7372, null)).toBeNull();
    expect(promoStart(null, 15)).toBeNull();
    expect(promoStart(7372, 100)).toBeNull();
  });
  it('광고비 = 행사가 × 초도 물량 × 5.94%, 천 원 단위', () => {
    expect(PROMO_AD_PCT).toBe(5.94);
    expect(adStart(6266, 500)).toBe(186000);
    expect(adStart(6266, null)).toBeNull();
    expect(adStart(null, 500)).toBeNull();
  });
});
