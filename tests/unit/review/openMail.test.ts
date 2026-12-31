// 메일 열기 (API_SPEC 0.10 §3.6, main #208): 브라우저에 남긴 supplier_id 대신 지금 목록에서 이름으로 번호를 다시 찾아요.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { openMail } from '../../../src/features/review/flow';

const row = (id: string, name: string, hasEmail = true) => ({ supplier_id: id, supplier_name: name, has_email: hasEmail });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(rows: ReturnType<typeof row>[], email: Record<string, string> = {}) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      calls.push(url);
      if (url.endsWith('/suppliers')) return json({ data: { suppliers: rows }, meta: { notes: [] } });
      const id = url.match(/\/suppliers\/([^/]+)\/email$/)?.[1] ?? '';
      const r = rows.find((x) => x.supplier_id === id);
      return r ? json({ data: { supplier_id: id, supplier_name: r.supplier_name, email: email[id] ?? 'a@example.com' } }) : json({ code: 'supplier_not_found', message: '없음' }, 404);
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('openMail', () => {
  it('finds the current number by name, not the number kept in the browser', async () => {
    // 적재 뒤 '예시 A 농원'이 S003 → S007로 바뀐 경우
    const calls = stub([row('S003', '예시 C 상회'), row('S007', '예시 A 농원')]);
    const loc = { href: '' };
    vi.stubGlobal('window', { location: loc });
    expect(await openMail('F01', '예시 A 농원', '딸기 견적 문의', '본문')).toBeNull();
    expect(calls.at(-1)).toMatch(/\/suppliers\/S007\/email$/);
    expect(loc.href).toMatch(/^mailto:a@example\.com\?subject=/);
  });

  it('does not open when the name is gone, appears twice, or has no e-mail', async () => {
    stub([row('S001', '예시 B 영농조합')]);
    expect(await openMail('F01', '예시 A 농원', 's', 't')).toContain('목록에 이 이름이 없어서');
    stub([row('S001', '예시 A 농원'), row('S002', '예시 A 농원')]);
    expect(await openMail('F01', '예시 A 농원', 's', 't')).toContain('같은 이름의 공급사가 여럿');
    stub([row('S001', '예시 A 농원', false)]);
    expect(await openMail('F01', '예시 A 농원', 's', 't')).toBe('메일 정보 없음');
  });

  it('does not open when the server says the list is locked (login ended)', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        calls.push(url);
        if (url.endsWith('/auth/me')) return json({ data: { logged_in: false, login_id: null, display_name: null }, meta: {} });
        return json({ data: { locked: true, supplier_count: 50, suppliers: [] }, meta: { notes: [] } });
      }),
    );
    expect(await openMail('F01', '예시 A 농원', 's', 't')).toContain('다시 로그인');
    expect(calls.some((u) => /\/email$/.test(u))).toBe(false);
  });
});
