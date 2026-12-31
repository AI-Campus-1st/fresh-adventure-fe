// 시연용 예시 회신은 `?seed=1`로 연 시연에서만 보여요(fe #94 선진 리뷰 12/31). 요청 글은 우리 가격을 먼저 알리지 않아요.
import { afterEach, describe, expect, it } from 'vitest';

import { DEMO_KEY, demoReply, withDemoRows } from '../../../src/dev/demoReplies';
import { ASK_TERMS } from '../../../src/features/review/flow';

function stubStorage(on: boolean) {
  const m = new Map<string, string>(on ? [[DEMO_KEY, '1']] : []);
  (globalThis as { localStorage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> }).localStorage = {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe('시연용 예시 회신', () => {
  it('is hidden for a real user: no demo rows, no demo reply', () => {
    stubStorage(false);
    expect(withDemoRows([])).toEqual([]);
    expect(demoReply('S901')).toBeNull();
  });

  it('shows only in a browser opened with ?seed=1', () => {
    stubStorage(true);
    expect(withDemoRows([]).length).toBeGreaterThan(0);
    expect(demoReply('S901')).not.toBeNull();
  });
});

describe('견적 요청 글에서 묻는 것 (기획안 §4.9)', () => {
  it('asks 품종, 원산지, 견적 유효 기간 and never our own price', () => {
    for (const w of ['품종', '원산지', 'MOQ', '유통기한', '포장 단위', '견적 유효 기간']) expect(ASK_TERMS).toContain(w);
    expect(ASK_TERMS).not.toMatch(/목표 원가|행사가/);
  });
});
