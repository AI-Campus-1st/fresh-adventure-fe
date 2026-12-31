// ① 1개 무게 칸 (BUSINESS_ANALYTICS §5.5.1): 어느 품목에 보이는지, 무엇을 보내는지, 결과 줄 문구. 5,631원은 §5.9 R8(16,893 ÷ (10 × 0.3)).
import { describe, expect, it } from 'vitest';

import { pieceUnit, weightLine, weightValue } from '../../../src/features/review/RetailWeight';

const retail = (unit: string | null) => ({ price: 16893, ym: '2026-11', unit, per_kg: null });

describe('1개 무게 칸', () => {
  it('개·포기 단위 품목에만 보여요', () => {
    expect(pieceUnit(retail('10개'), 'kg')).toBe('개');
    expect(pieceUnit(retail('5개'), 'kg')).toBe('개');
    expect(pieceUnit(retail('1포기'), 'kg')).toBe('포기');
    expect(pieceUnit(retail('kg'), 'kg')).toBeNull();
    expect(pieceUnit(retail('1개'), '개')).toBeNull(); // 수박: 판매가도 1개 기준
    expect(pieceUnit(null, 'kg')).toBeNull(); // 이번 달 가격 없음
  });

  it('빈칸과 치는 중인 값은 보내지 않고, 잘못된 글은 서버에 맡겨요', () => {
    expect(weightValue('')).toBeNull();
    expect(weightValue('0.')).toBeNull();
    expect(weightValue('0.3')).toBe(0.3);
    expect(weightValue('0')).toBe(0);
    expect(weightValue('삼백')).toBe('삼백');
  });

  it('서버 값을 그대로 보여 주고, 앞 무게의 값은 보여 주지 않아요', () => {
    const got = { weight: '0.3', perKg: 5631, err: null };
    expect(weightLine('0.3', got)).toEqual({ bold: '1kg에 5,631원', text: '내가 넣은 무게로 계산한 1kg 가격이에요.' });
    expect(weightLine('0.35', got).text).toBe('계산 중…');
    expect(weightLine('', got).text).toContain('바로 비교할 수 없어요');
    expect(weightLine('0', { weight: '0', perKg: null, err: '0보다 커야 해요' })).toEqual({ text: '0보다 커야 해요', err: true });
  });
});
