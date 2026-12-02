import fc from 'fast-check';
import { describe, it } from 'vitest';
import { expect } from 'vitest';
import { ChimeConfigSchema, minutesOfDay } from './config';
import { DEFAULT_CATCH_UP_MS, evaluate } from './evaluate';
import { isQuiet, slotsBetween } from './slots';
import { BASE_CONFIG, configArb, instantArb } from './test-util';
import { offsetMs } from './zone';

const HOUR = 3600_000;
const spanArb = fc.integer({ min: 1, max: 72 * HOUR });
const RUNS = { numRuns: 200 };

describe('chime scheduler properties', () => {
  it('P5.0 generated configs are valid', () => {
    fc.assert(
      fc.property(configArb, (c) => ChimeConfigSchema.safeParse(c).success),
      RUNS,
    );
  });

  it('P5.1 slots are inside (from, to] and never inside quiet hours', () => {
    fc.assert(
      fc.property(configArb, instantArb, spanArb, (c, from, span) => {
        const to = from + span;
        for (const s of slotsBetween(c, from, to)) {
          expect(s.utcMs).toBeGreaterThan(from);
          expect(s.utcMs).toBeLessThanOrEqual(to);
          expect(isQuiet(c, minutesOfDay(s.localTime))).toBe(false);
        }
      }),
      RUNS,
    );
  });

  it('P5.2 slots are strictly increasing with unique ids (across DST too)', () => {
    fc.assert(
      fc.property(configArb, instantArb, spanArb, (c, from, span) => {
        const slots = slotsBetween(c, from, from + span);
        for (let i = 1; i < slots.length; i++) {
          expect(slots[i]?.utcMs ?? 0).toBeGreaterThan(slots[i - 1]?.utcMs ?? 0);
        }
        expect(new Set(slots.map((s) => s.id)).size).toBe(slots.length);
      }),
      RUNS,
    );
  });

  it('P5.3 hourly slots under one UTC offset are exactly one hour apart', () => {
    fc.assert(
      fc.property(configArb, instantArb, spanArb, (base, from, span) => {
        const c = {
          ...base,
          mode: 'hourly' as const,
          quietHours: { start: '00:00', end: '00:00' },
        };
        const slots = slotsBetween(c, from, from + span);
        for (let i = 1; i < slots.length; i++) {
          const a = slots[i - 1];
          const b = slots[i];
          if (!a || !b) continue;
          if (offsetMs(a.utcMs, c.timeZone) === offsetMs(b.utcMs, c.timeZone)) {
            expect(b.utcMs - a.utcMs).toBe(HOUR);
          }
        }
      }),
      RUNS,
    );
  });

  it('P5.4 evaluating twice with the returned cursor never repeats a slot', () => {
    fc.assert(
      fc.property(
        configArb,
        instantArb,
        fc.integer({ min: 1, max: 6 * HOUR }),
        (c, last, gap) => {
          const now = last + gap;
          const first = evaluate(c, now, last);
          const second = evaluate(c, now, first.lastFiredMs);
          expect(second.due).toEqual([]);
          expect(second.expired).toEqual([]);
          const third = evaluate(c, now + 1000, first.lastFiredMs);
          const firstIds = new Set([...first.due, ...first.expired].map((s) => s.id));
          for (const s of third.due) expect(firstIds.has(s.id)).toBe(false);
        },
      ),
      RUNS,
    );
  });

  it('P5.5 reconnect after any outage plays only fresh slots', () => {
    fc.assert(
      fc.property(
        configArb,
        instantArb,
        fc.integer({ min: 1, max: 30 * 24 * HOUR }),
        (c, last, gap) => {
          const now = last + gap;
          const r = evaluate(c, now, last);
          for (const s of r.due) {
            expect(now - s.utcMs).toBeLessThanOrEqual(DEFAULT_CATCH_UP_MS);
          }
          for (const s of r.expired) {
            expect(now - s.utcMs).toBeGreaterThan(DEFAULT_CATCH_UP_MS);
          }
          // Slots are at least 15 min apart in every non-custom mode, so at most one is fresh.
          if (c.mode !== 'custom') expect(r.due.length).toBeLessThanOrEqual(1);
        },
      ),
      RUNS,
    );
  });

  it('P5.6 invalid configurations never parse', () => {
    const invalid = fc.oneof(
      fc.record({ repetitions: fc.oneof(fc.integer({ max: 0 }), fc.integer({ min: 6 })) }),
      fc.record({ volume: fc.oneof(fc.double({ max: -0.001, noNaN: true }), fc.double({ min: 1.001, noNaN: true })) }),
      fc.record({ timeZone: fc.constantFrom('', 'Nowhere/City', 'Mars/Base', 'x'.repeat(65)) }),
      fc.record({ customTimes: fc.constant(['24:00']) }),
      fc.record({ quietHours: fc.constant({ start: '7:00', end: '08:00' }) }),
      fc.record({ mode: fc.constant('custom' as const), customTimes: fc.constant([] as string[]) }),
    );
    fc.assert(
      fc.property(invalid, (over) => !ChimeConfigSchema.safeParse({ ...BASE_CONFIG, ...over }).success),
      RUNS,
    );
  });
});
