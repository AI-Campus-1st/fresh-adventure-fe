// Backend API client. Screens show values from the API as returned; they do not recalculate them (CLAUDE.md).
// Response envelope: { data, meta } (API_SPEC §1). Errors follow API_SPEC error codes.

const BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** GET `/v1{path}` and return the parsed JSON body. */
export async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}/v1${path}`, { ...init, headers: { Accept: 'application/json', ...init?.headers } });
  if (!res.ok) {
    let code: string | null = null;
    let message = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { error?: { code?: string; message?: string } };
      code = body.error?.code ?? null;
      message = body.error?.message ?? message;
    } catch {
      // Body is not JSON; keep the status message.
    }
    throw new ApiError(res.status, code, message);
  }
  return (await res.json()) as T;
}
