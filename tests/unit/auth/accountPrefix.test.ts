// 도입 검토 흐름·기록을 계정마다 나눠요(fe #94 선진·민지 리뷰 12/31): 로그아웃하거나 다른 계정으로 바꾸면 앞 계정이 고른 공급사가 보이지 않아요.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { accountPrefix, logIn, logOut } from '../../../src/features/auth/login';
import { readAllRecords, readInbox } from '../../../src/features/records/reviewRecords';

function fakeStorage() {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}
const state = (id: string | null) => ({ data: { logged_in: id !== null, login_id: id, display_name: id }, meta: {} });
const answer = (id: string | null) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(state(id)), { status: 200 })));
const rec = (name: string) => [{ at: '2026-12-31', decision: 'hold', supplierId: 'S1', supplierName: name, price: 1000 }];
const flow = (name: string) => ({ picks: [{ id: 'S1', name, price: 1000, source: 'listed' }], requested: ['S1'], quotes: {}, alt: null, detail: null });

afterEach(() => vi.unstubAllGlobals());

describe('accountPrefix', () => {
  it('keeps each account and the logged-out records apart', async () => {
    const ls = fakeStorage();
    vi.stubGlobal('localStorage', ls);

    answer(null);
    await logOut();
    expect(accountPrefix('fa.review.records.')).toBe('fa.review.records.');

    answer('demo');
    await logIn('demo', 'pw');
    expect(accountPrefix('fa.review.records.')).toBe('fa.review.records@demo.');
    ls.setItem(`${accountPrefix('fa.review.records.')}F01`, JSON.stringify(rec('데모 농원')));
    ls.setItem(`${accountPrefix('fa.review.flow.')}F01`, JSON.stringify(flow('데모 농원')));
    expect(readAllRecords().map((g) => g.versions[0]?.supplierName)).toEqual(['데모 농원']);
    expect(readInbox().map((r) => r.pick.name)).toEqual(['데모 농원']);

    // 다른 계정: 앞 계정이 고른 공급사·기록이 안 보여요
    answer('mina');
    await logIn('mina', 'pw');
    expect(readAllRecords()).toEqual([]);
    expect(readInbox()).toEqual([]);

    // 로그아웃: 마찬가지로 안 보여요
    answer(null);
    await logOut();
    expect(readAllRecords()).toEqual([]);
    expect(readInbox()).toEqual([]);
  });
});
