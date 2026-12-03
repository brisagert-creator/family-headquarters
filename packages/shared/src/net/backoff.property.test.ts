import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { backoffDelay } from './backoff';

describe('P2.1 reconnect backoff', () => {
  it('never exceeds the cap and is non-decreasing without jitter', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5000 }),
        fc.integer({ min: 1, max: 120_000 }),
        fc.integer({ min: 0, max: 60 }),
        (base, cap, n) => {
          let prev = 0;
          for (let a = 0; a <= n; a++) {
            const d = backoffDelay(a, base, cap);
            expect(d).toBeLessThanOrEqual(cap);
            expect(d).toBeGreaterThanOrEqual(prev);
            prev = d;
          }
        },
      ),
    );
  });
  it('jitter keeps the delay within the cap', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), fc.double({ min: -1, max: 2, noNaN: true }), (a, j) => {
        expect(backoffDelay(a, 500, 30_000, j)).toBeLessThanOrEqual(30_000);
      }),
    );
  });
});
