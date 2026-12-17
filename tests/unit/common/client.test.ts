// API error bodies follow API_SPEC §4: { code, message, request_id } at the top level (be app/core/errors.py).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiPost } from '../../../src/services/api/client';

afterEach(() => vi.unstubAllGlobals());

describe('API errors', () => {
  it('reads code and message from the top level of the error body', async () => {
    const body = { code: 'research_not_found', message: 'No completed research with this parent_research_id', request_id: 'x' };
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status: 404, headers: { 'Content-Type': 'application/json' } }));
    const e = await apiPost('/research', {}).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect((e as ApiError).status).toBe(404);
    expect((e as ApiError).code).toBe('research_not_found');
  });

  it('keeps the status when the body is not JSON', async () => {
    vi.stubGlobal('fetch', async () => new Response('oops', { status: 502 }));
    const e = (await apiPost('/research', {}).catch((x: unknown) => x)) as ApiError;
    expect(e.code).toBeNull();
    expect(e.message).toBe('HTTP 502');
  });
});
