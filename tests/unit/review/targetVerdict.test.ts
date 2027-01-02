import { describe, expect, it } from 'vitest';
import { targetVerdict } from '../../../src/features/review/SimResult';
import { SHIP_EXTRA_NOTE } from '../../../src/features/review/flow';

// 12/31 멘토 테스트: 마진율 카드에 목표 충족/미달 (서버 purchase_price_gap 부호로 판단, ③·⑤와 같은 말).
const sim = (gap: number | null | undefined) => ({ target_margin: gap === undefined ? null : ({ purchase_price_gap: gap } as never) });

describe('targetVerdict', () => {
  it('meets the target when the purchase price is at or below the target cost', () => {
    expect(targetVerdict(sim(-2575), '15')).toEqual({ tone: 'ok', text: '목표 15% 충족' });
    expect(targetVerdict(sim(0), '20')).toEqual({ tone: 'ok', text: '목표 20% 충족' });
  });
  it('falls short when the purchase price is above the target cost', () => {
    expect(targetVerdict(sim(3860), '30')).toEqual({ tone: 'short', text: '목표 30% 미달' });
  });
  it('shows nothing without a target or a server value', () => {
    expect(targetVerdict(sim(100), '')).toBeNull();
    expect(targetVerdict(sim(100), undefined)).toBeNull();
    expect(targetVerdict(sim(null), '30')).toBeNull();
    expect(targetVerdict(sim(undefined), '30')).toBeNull();
  });
  it('drops the verdict for a quote with shipping billed separately (same as ③·⑤)', () => {
    expect(targetVerdict(sim(-2575), '15', true)).toEqual({ tone: 'muted', text: SHIP_EXTRA_NOTE });
    expect(targetVerdict(sim(3860), '30', true)).toEqual({ tone: 'muted', text: SHIP_EXTRA_NOTE });
  });
});
