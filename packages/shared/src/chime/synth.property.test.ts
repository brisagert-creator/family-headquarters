import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CHIME_SOUNDS } from './config';
import { chimeSynthSpec } from './sounds';
import { SynthSpecSchema, synthesize, totalDurationMs } from './synth';

const validSpec = fc.record({
  frequencyHz: fc.double({ min: 100, max: 4000, noNaN: true }),
  toneMs: fc.integer({ min: 50, max: 1500 }),
  gapMs: fc.integer({ min: 0, max: 500 }),
  repetitions: fc.integer({ min: 1, max: 5 }),
  volume: fc.double({ min: 0, max: 1, noNaN: true }),
});

describe('synthesizer properties (R5.16)', () => {
  it('P5.7a samples are finite and within [-1, 1] and never exceed volume', () => {
    fc.assert(
      fc.property(validSpec, fc.constantFrom(8000, 22050, 44100), (spec, sr) => {
        const out = synthesize(spec, sr);
        let allFinite = true;
        let peak = 0;
        for (const v of out) {
          if (!Number.isFinite(v)) allFinite = false;
          peak = Math.max(peak, Math.abs(v));
        }
        expect(allFinite).toBe(true);
        expect(peak).toBeLessThanOrEqual(1);
        expect(peak).toBeLessThanOrEqual(spec.volume + 1e-6);
      }),
      { numRuns: 30 },
    );
  });

  it('P5.7b length matches the configured duration within 5 ms', () => {
    fc.assert(
      fc.property(validSpec, fc.constantFrom(8000, 22050, 44100), (spec, sr) => {
        const out = synthesize(spec, sr);
        const actualMs = (out.length / sr) * 1000;
        expect(Math.abs(actualMs - totalDurationMs(spec))).toBeLessThanOrEqual(5);
      }),
      { numRuns: 60 },
    );
  });

  it('every configurable sound yields a valid synth spec for any valid repetitions/volume', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...CHIME_SOUNDS),
        fc.integer({ min: 1, max: 5 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (sound, reps, vol) => {
          const spec = chimeSynthSpec(sound, reps, vol);
          expect(SynthSpecSchema.safeParse(spec).success).toBe(true);
          expect(spec.volume).toBeLessThanOrEqual(vol + 1e-9);
        },
      ),
    );
  });

  it('P5.7c invalid repetitions and durations are rejected', () => {
    const base = { frequencyHz: 880, toneMs: 300, gapMs: 100, repetitions: 2, volume: 0.5 };
    fc.assert(
      fc.property(
        fc.oneof(
          fc.record({ repetitions: fc.oneof(fc.integer({ max: 0 }), fc.integer({ min: 6 })) }),
          fc.record({ repetitions: fc.double({ min: 1.1, max: 1.9, noNaN: true }) }),
          fc.record({ toneMs: fc.oneof(fc.integer({ max: 49 }), fc.integer({ min: 5001 })) }),
          fc.record({ toneMs: fc.constant(Number.NaN) }),
        ),
        (over) => {
          expect(() => synthesize({ ...base, ...over })).toThrow();
        },
      ),
      { numRuns: 100 },
    );
  });
});
