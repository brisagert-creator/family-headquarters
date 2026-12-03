/** Small JSON client for parent-only routes. Errors carry the server's code and message. */
export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError('server_unavailable', "Can't reach the Family HQ server.", 0);
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const e = (json as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(e?.code ?? 'http_error', e?.message ?? `HTTP ${res.status}`, res.status);
  }
  return json as T;
}

export interface AuthStatus {
  pinSet: boolean;
  signedIn: boolean;
  canSetUpHere: boolean;
}

export const authStatus = () => api<AuthStatus>('GET', '/api/auth/status');
export const setupPin = (pin: string) => api<{ ok: true }>('POST', '/api/auth/setup', { pin });
export const login = (pin: string) => api<{ ok: true }>('POST', '/api/auth/login', { pin });
export const logout = () => api<{ ok: true }>('POST', '/api/auth/logout');
export const changePin = (current: string, next: string) => api<{ ok: true }>('POST', '/api/auth/change', { current, next });

/** Signals "session expired, sign in again" to the parent gate. */
export const isAuthError = (e: unknown) => e instanceof ApiError && (e.code === 'auth_required' || e.code === 'pin_required');
