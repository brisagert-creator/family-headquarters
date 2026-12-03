import { createHash, randomBytes } from 'node:crypto';

export const IDLE_MS = 30 * 60_000; // R7.3
export const ABSOLUTE_MS = 12 * 3600_000; // R7.3
const MAX_SESSIONS = 50;

export interface Session {
  createdAt: number;
  lastSeenAt: number;
}

/** Pure expiry rule: valid iff neither the idle nor the absolute limit has passed (P7.2). */
export function sessionValid(s: Session, now: number, idleMs = IDLE_MS, absoluteMs = ABSOLUTE_MS): boolean {
  return now >= s.createdAt && now - s.lastSeenAt <= idleMs && now - s.createdAt <= absoluteMs;
}

const digest = (token: string) => createHash('sha256').update(token).digest('base64url');

/**
 * Parent sessions. Tokens are 256-bit random; only their SHA-256 is kept, in memory.
 * (Deviation from spec 07 design, which said SQLite: in memory, a restart signs parents out,
 * which is acceptable for a home server and keeps no session material on disk.)
 */
export class SessionStore {
  private readonly sessions = new Map<string, Session>();

  constructor(private readonly now: () => number = Date.now) {}

  create(): string {
    const token = randomBytes(32).toString('base64url');
    const t = this.now();
    this.prune(t);
    if (this.sessions.size >= MAX_SESSIONS) {
      const oldest = [...this.sessions.entries()].sort((a, b) => a[1].lastSeenAt - b[1].lastSeenAt)[0];
      if (oldest) this.sessions.delete(oldest[0]);
    }
    this.sessions.set(digest(token), { createdAt: t, lastSeenAt: t });
    return token;
  }

  /** Validates and refreshes the idle timer. */
  touch(token: string | undefined): boolean {
    if (!token || token.length > 200) return false;
    const key = digest(token);
    const s = this.sessions.get(key);
    if (!s) return false;
    const t = this.now();
    if (!sessionValid(s, t)) {
      this.sessions.delete(key);
      return false;
    }
    s.lastSeenAt = t;
    return true;
  }

  revoke(token: string | undefined): void {
    if (token) this.sessions.delete(digest(token));
  }

  /** R7.11: after a PIN change, only the session that made the change survives. */
  revokeAllExcept(token: string | undefined): void {
    const keep = token ? digest(token) : null;
    for (const k of [...this.sessions.keys()]) if (k !== keep) this.sessions.delete(k);
  }

  /** Test helper: true if any stored key equals the raw token (it never should). */
  storesPlaintext(token: string): boolean {
    return this.sessions.has(token);
  }

  get size(): number {
    return this.sessions.size;
  }

  private prune(t: number): void {
    for (const [k, s] of this.sessions) if (!sessionValid(s, t)) this.sessions.delete(k);
  }
}
