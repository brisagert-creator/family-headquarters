/** HTTP access to the Cast Manager and the Family HQ server. No Cast protocol logic here (R8.1). */

export class ToolError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly retryable = false,
  ) {
    super(message);
  }
}

export interface Backend {
  cast(method: 'GET' | 'POST', path: string, timeoutMs?: number): Promise<unknown>;
  server(path: string, timeoutMs?: number): Promise<unknown>;
  /** Loopback URLs in use, reported (as ports) by get_application_health for diagnosis. */
  endpoints?: { cast: string; server: string };
}

async function getJson(url: string, method: 'GET' | 'POST', timeoutMs: number, what: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { method, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError') {
      throw new ToolError('timeout', `${what} did not answer within ${timeoutMs} ms`, true);
    }
    throw new ToolError(`${what === 'Cast Manager' ? 'cast_manager' : 'server'}_unavailable`, `${what} is not reachable`, true);
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (body as { error?: { code?: unknown; message?: unknown; retryable?: unknown } } | null)?.error;
    throw new ToolError(
      typeof err?.code === 'string' ? err.code : `http_${res.status}`,
      typeof err?.message === 'string' ? err.message : `${what} returned HTTP ${res.status}`,
      err?.retryable === true,
    );
  }
  return body;
}

export function httpBackend(castUrl: string, serverUrl: string): Backend {
  const trim = (u: string) => u.replace(/\/$/, '');
  return {
    endpoints: { cast: castUrl, server: serverUrl },
    cast: (method, path, timeoutMs = 15_000) => getJson(`${trim(castUrl)}${path}`, method, timeoutMs, 'Cast Manager'),
    server: (path, timeoutMs = 5_000) => getJson(`${trim(serverUrl)}${path}`, 'GET', timeoutMs, 'Family HQ server'),
  };
}
