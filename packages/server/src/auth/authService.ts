import type { HouseholdRepo } from '../db/householdRepo';
import { credentialProblem, DEFAULT_SCRYPT, hashSecret, type ScryptParams, verifySecret } from './credentials';
import { FailureLimiter } from './rateLimit';
import { SessionStore } from './sessions';

const KEY = 'parent_credential';

export type LoginResult =
  | { ok: true; token: string }
  | { ok: false; code: 'no_pin' | 'invalid_pin' | 'rate_limited'; retryAfterSeconds?: number };

/** Parent administration (spec 07). One household credential; many sessions. */
export class AuthService {
  readonly sessions: SessionStore;
  private readonly limiter: FailureLimiter;

  constructor(
    private readonly repo: HouseholdRepo,
    private readonly opts: { now?: () => number; scrypt?: ScryptParams } = {},
  ) {
    this.sessions = new SessionStore(opts.now);
    this.limiter = new FailureLimiter(5, 10 * 60_000, opts.now);
  }

  pinSet(): boolean {
    return typeof this.repo.getSetting(KEY) === 'string';
  }

  /** First-run setup (R7.1). Fails if a credential already exists. */
  async setup(secret: unknown): Promise<{ ok: true; token: string } | { ok: false; code: string; message: string }> {
    if (this.pinSet()) return { ok: false, code: 'already_set', message: 'A parent PIN already exists. Sign in instead.' };
    const problem = credentialProblem(secret);
    if (problem) return { ok: false, code: 'weak_pin', message: problem };
    this.repo.setSetting(KEY, await hashSecret(secret as string, this.opts.scrypt ?? DEFAULT_SCRYPT));
    return { ok: true, token: this.sessions.create() };
  }

  async login(secret: unknown, clientKey: string): Promise<LoginResult> {
    const stored = this.repo.getSetting(KEY);
    if (typeof stored !== 'string') return { ok: false, code: 'no_pin' };
    const wait = this.limiter.retryAfterMs(clientKey);
    if (wait > 0) return { ok: false, code: 'rate_limited', retryAfterSeconds: Math.ceil(wait / 1000) };
    const good = typeof secret === 'string' && secret.length <= 128 && (await verifySecret(secret, stored));
    if (!good) {
      this.limiter.recordFailure(clientKey);
      return { ok: false, code: 'invalid_pin' };
    }
    this.limiter.recordSuccess(clientKey);
    return { ok: true, token: this.sessions.create() };
  }

  /** R7.11: change the credential and sign out every other session. */
  async change(current: unknown, next: unknown, token: string | undefined): Promise<{ ok: true } | { ok: false; code: string; message: string }> {
    const stored = this.repo.getSetting(KEY);
    if (typeof stored !== 'string' || typeof current !== 'string' || !(await verifySecret(current, stored))) {
      return { ok: false, code: 'invalid_pin', message: 'The current PIN is not right.' };
    }
    const problem = credentialProblem(next);
    if (problem) return { ok: false, code: 'weak_pin', message: problem };
    this.repo.setSetting(KEY, await hashSecret(next as string, this.opts.scrypt ?? DEFAULT_SCRYPT));
    this.sessions.revokeAllExcept(token);
    return { ok: true };
  }
}
