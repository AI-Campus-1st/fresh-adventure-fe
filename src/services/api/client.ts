// Backend API client. Screens show values from the API as returned; they do not recalculate them (CLAUDE.md).
// Response envelope: { data, meta } (API_SPEC §1). Errors follow API_SPEC error codes.

const BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export interface ApiFieldError {
  loc: Array<string | number>;
  msg: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  /** Field errors of a `validation_error` (be app/core/errors.py): `loc` path and message. Empty otherwise. */
  readonly fields: ApiFieldError[];

  constructor(status: number, code: string | null, message: string, fields: ApiFieldError[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** GET `/v1{path}` and return the parsed JSON body. */
export async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}/v1${path}`, { ...init, headers: { Accept: 'application/json', ...init?.headers } });
  return readBody<T>(res);
}

/** POST a JSON body to `/v1{path}` and return the parsed JSON body (for example `POST /v1/research` → `202`). */
export async function apiPost<T>(path: string, body: unknown, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}/v1${path}`, {
    ...init,
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    body: JSON.stringify(body),
  });
  return readBody<T>(res);
}

async function readBody<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let code: string | null = null;
    let message = `HTTP ${res.status}`;
    let fields: ApiFieldError[] = [];
    try {
      // API_SPEC §4 (be app/core/errors.py): { code, message, request_id } at the top level.
      const body = (await res.json()) as { code?: string; message?: string; errors?: ApiFieldError[] };
      code = body.code ?? null;
      message = body.message ?? message;
      fields = Array.isArray(body.errors) ? body.errors : [];
    } catch {
      // Body is not JSON; keep the status message.
    }
    throw new ApiError(res.status, code, message, fields);
  }
  return (await res.json()) as T;
}
