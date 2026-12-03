import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HouseholdRepo } from '../db/householdRepo';
import { migrate, openDatabase } from '../db/migrate';
import { migrations } from '../db/migrations';
import { AuthService } from './authService';
import { credentialProblem, hashSecret, verifySecret } from './credentials';
import { FailureLimiter } from './rateLimit';
import { sessionValid, SessionStore } from './sessions';

const FAST = { N: 2 ** 10, r: 8, p: 1 }; // tests only; production uses N=2^15
const pinArb = fc.stringMatching(/^\d{6,12}$/);

describe('credentials (P7.1, R7.2)', () => {
  it('verify(hash(p), p) is true and verify(hash(p), q) is false', async () => {
    await fc.assert(
      fc.asyncProperty(pinArb, pinArb, async (p, q) => {
        const h = await hashSecret(p, FAST);
        expect(await verifySecret(p, h)).toBe(true);
        if (p !== q) expect(await verifySecret(q, h)).toBe(false);
        expect(h).not.toContain(p);
      }),
      { numRuns: 25 },
    );
  });

  it('same PIN hashes differently each time (unique salt)', async () => {
    expect(await hashSecret('123456', FAST)).not.toBe(await hashSecret('123456', FAST));
  });

  it('malformed stored values never verify', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 80 }), async (s) => {
        expect(await verifySecret('123456', s)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('R7.1 rules: 6-12 digit PIN or 8-128 character password', () => {
    expect(credentialProblem('12345')).not.toBeNull();
    expect(credentialProblem('123456')).toBeNull();
    expect(credentialProblem('1234567890123')).not.toBeNull();
    expect(credentialProblem('short')).not.toBeNull();
    expect(credentialProblem('correct horse')).toBeNull();
    expect(credentialProblem(123456)).not.toBeNull();
  });
});

describe('sessions (P7.2, R7.3)', () => {
  it('valid iff neither the idle nor the absolute limit has passed, for any activity timeline', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 40 * 60_000 }), { maxLength: 40 }), (gaps) => {
        let clock = 1_000_000;
        const store = new SessionStore(() => clock);
        const token = store.create();
        const created = clock;
        let last = clock;
        let alive = true;
        for (const g of gaps) {
          clock += g;
          const expected: boolean = alive && clock - last <= 30 * 60_000 && clock - created <= 12 * 3600_000;
          expect(store.touch(token)).toBe(expected);
          if (expected) last = clock;
          alive = expected;
        }
      }),
    );
  });

  it('pure rule agrees at the boundaries', () => {
    const s = { createdAt: 0, lastSeenAt: 0 };
    expect(sessionValid(s, 30 * 60_000)).toBe(true);
    expect(sessionValid(s, 30 * 60_000 + 1)).toBe(false);
    expect(sessionValid({ createdAt: 0, lastSeenAt: 12 * 3600_000 }, 12 * 3600_000 + 1)).toBe(false);
  });

  it('P4.4-style: the store never keeps the plaintext token', () => {
    const store = new SessionStore();
    const t = store.create();
    expect(store.storesPlaintext(t)).toBe(false);
    expect(store.touch(t)).toBe(true);
  });
});

describe('failure limiter (P7.3, R7.4)', () => {
  it('never allows more than 5 failures in any 10-minute window, and recovers after it', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 5 * 60_000 }), { minLength: 1, maxLength: 60 }), (gaps) => {
        let clock = 0;
        const lim = new FailureLimiter(5, 10 * 60_000, () => clock);
        const accepted: number[] = [];
        for (const g of gaps) {
          clock += g;
          if (lim.retryAfterMs('ip') === 0) {
            lim.recordFailure('ip');
            accepted.push(clock);
          }
        }
        for (const t of accepted) {
          expect(accepted.filter((x) => x > t - 10 * 60_000 && x <= t).length).toBeLessThanOrEqual(5);
        }
        clock += 10 * 60_000;
        expect(lim.retryAfterMs('ip')).toBe(0);
      }),
    );
  });
});

describe('AuthService', () => {
  function svc() {
    const db = openDatabase(':memory:');
    migrate(db, migrations);
    let clock = 0;
    return { auth: new AuthService(new HouseholdRepo(db), { now: () => clock, scrypt: FAST }), tick: (ms: number) => (clock += ms) };
  }

  it('setup once, then login; wrong PINs are rate limited even if the right one follows', async () => {
    const { auth, tick } = svc();
    expect((await auth.login('123456', 'ip')).ok).toBe(false);
    expect((await auth.setup('123456')).ok).toBe(true);
    expect(await auth.setup('999999')).toMatchObject({ ok: false, code: 'already_set' });
    for (let i = 0; i < 5; i++) expect(await auth.login('000000', 'ip')).toMatchObject({ ok: false, code: 'invalid_pin' });
    expect(await auth.login('123456', 'ip')).toMatchObject({ ok: false, code: 'rate_limited' });
    expect((await auth.login('123456', 'other-ip')).ok).toBe(true);
    tick(10 * 60_000 + 1);
    expect((await auth.login('123456', 'ip')).ok).toBe(true);
  });

  it('R7.11 changing the PIN signs out other sessions only', async () => {
    const { auth } = svc();
    const setup = await auth.setup('123456');
    if (!setup.ok) throw new Error('setup');
    const other = await auth.login('123456', 'ip2');
    if (!other.ok) throw new Error('login');
    expect((await auth.change('123456', '654321', setup.token)).ok).toBe(true);
    expect(auth.sessions.touch(setup.token)).toBe(true);
    expect(auth.sessions.touch(other.token)).toBe(false);
    expect((await auth.login('654321', 'ip3')).ok).toBe(true);
  });
});
