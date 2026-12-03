import type { IncomingMessage } from 'node:http';
import express, { type NextFunction, type Request, type Response, Router } from 'express';
import type { AuthService } from '../auth/authService';
import { ABSOLUTE_MS } from '../auth/sessions';
import { originAllowed } from './origin';

export const COOKIE = 'fhq_session';

export function readCookie(req: IncomingMessage, name = COOKIE): string | undefined {
  const header = req.headers.cookie;
  if (!header || header.length > 4096) return undefined;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

export function isLoopback(req: IncomingMessage): boolean {
  const a = req.socket.remoteAddress ?? '';
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

function setSessionCookie(res: Response, token: string): void {
  // httpOnly + SameSite=Strict (R7.3, R7.9). No Secure flag: local HTTP by default (documented).
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', path: '/', maxAge: ABSOLUTE_MS });
}

const fail = (res: Response, status: number, code: string, message: string, extra: object = {}) =>
  res.status(status).json({ error: { code, message, ...extra } });

/**
 * Parent-only routes (R7.5): valid session cookie required, and state-changing requests must
 * come from our own page. Before any PIN exists the answer is `pin_required`, so the UI can
 * offer first-run setup.
 */
export function parentGuard(auth: AuthService, allowedOrigins: readonly string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.method !== 'GET' && !originAllowed(req, allowedOrigins)) {
      fail(res, 403, 'bad_origin', 'Request origin not allowed.');
      return;
    }
    if (!auth.pinSet()) {
      fail(res, 401, 'pin_required', 'Create a parent PIN first.');
      return;
    }
    if (!auth.sessions.touch(readCookie(req))) {
      fail(res, 401, 'auth_required', 'Parent sign-in required.');
      return;
    }
    next();
  };
}

export function authRouter(auth: AuthService, allowedOrigins: readonly string[]): Router {
  const r = Router();
  r.use(express.json({ limit: '1kb' }));
  r.use((req, res, next) => {
    if (req.method !== 'GET' && !originAllowed(req, allowedOrigins)) {
      fail(res, 403, 'bad_origin', 'Request origin not allowed.');
      return;
    }
    next();
  });
  const body = (req: Request) => (req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {});

  r.get('/status', (req, res) => {
    res.json({ pinSet: auth.pinSet(), signedIn: auth.sessions.touch(readCookie(req)), canSetUpHere: isLoopback(req) });
  });

  r.post('/setup', async (req, res) => {
    // Only on the computer running Family HQ, so nobody else on the Wi-Fi can claim the household.
    if (!isLoopback(req)) {
      fail(res, 403, 'setup_local_only', 'Create the parent PIN on the computer that runs Family HQ.');
      return;
    }
    const result = await auth.setup(body(req)['pin']);
    if (!result.ok) {
      fail(res, result.code === 'already_set' ? 409 : 422, result.code, result.message);
      return;
    }
    setSessionCookie(res, result.token);
    res.json({ ok: true });
  });

  r.post('/login', async (req, res) => {
    const result = await auth.login(body(req)['pin'], req.socket.remoteAddress ?? 'unknown');
    if (result.ok) {
      setSessionCookie(res, result.token);
      res.json({ ok: true });
      return;
    }
    if (result.code === 'rate_limited') {
      res.setHeader('Retry-After', String(result.retryAfterSeconds ?? 60));
      fail(res, 429, 'rate_limited', `Too many tries. Wait ${result.retryAfterSeconds ?? 60} seconds.`, {
        retryAfterSeconds: result.retryAfterSeconds,
      });
      return;
    }
    if (result.code === 'no_pin') {
      fail(res, 409, 'pin_required', 'Create a parent PIN first.');
      return;
    }
    fail(res, 401, 'invalid_pin', 'That PIN is not right.');
  });

  r.post('/logout', (req, res) => {
    auth.sessions.revoke(readCookie(req));
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  r.post('/change', parentGuard(auth, allowedOrigins), async (req, res) => {
    const b = body(req);
    const result = await auth.change(b['current'], b['next'], readCookie(req));
    if (!result.ok) {
      fail(res, result.code === 'invalid_pin' ? 401 : 422, result.code, result.message);
      return;
    }
    res.json({ ok: true });
  });

  r.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err) {
      fail(res, 400, 'invalid_json', 'Body is not valid JSON.');
      return;
    }
    next(err);
  });
  return r;
}
