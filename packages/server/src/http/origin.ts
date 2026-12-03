import type { IncomingMessage } from 'node:http';

/** Same-origin, or listed. Browsers always send Origin on WebSocket upgrades and cross-site POSTs. */
export function originAllowed(req: IncomingMessage, allowed: readonly string[]): boolean {
  const origin = req.headers.origin;
  if (origin === undefined) return true; // non-browser clients (tests, CLI)
  if (allowed.includes(origin)) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}
