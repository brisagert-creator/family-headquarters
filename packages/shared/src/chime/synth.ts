import { z } from 'zod';

export const SynthSpecSchema = z.object({
  frequencyHz: z.number().min(100).max(4000),
  /** Length of one tone in milliseconds. */
  toneMs: z.number().min(50).max(5000),
  /** Silence between repetitions in milliseconds. */
  gapMs: z.number().min(0).max(2000),
  repetitions: z.number().int().min(1).max(5),
  /** Peak amplitude, 0-1. */
  volume: z.number().min(0).max(1),
});

export type SynthSpec = z.infer<typeof SynthSpecSchema>;

export function totalDurationMs(spec: SynthSpec): number {
  return spec.repetitions * spec.toneMs + (spec.repetitions - 1) * spec.gapMs;
}

/**
 * Generate a bell-like tone sequence as mono float samples in [-1, 1].
 * Throws a ZodError if the spec is invalid (R5.16).
 */
export function synthesize(input: unknown, sampleRate = 44_100): Float32Array<ArrayBuffer> {
  const spec = SynthSpecSchema.parse(input);
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192_000) {
    throw new RangeError('sampleRate must be an integer between 8000 and 192000');
  }
  const toneSamples = Math.round((spec.toneMs / 1000) * sampleRate);
  const gapSamples = Math.round((spec.gapMs / 1000) * sampleRate);
  const total = spec.repetitions * toneSamples + (spec.repetitions - 1) * gapSamples;
  const out = new Float32Array(total);
  const attack = Math.max(1, Math.round(0.005 * sampleRate));
  // Decay so the tone is about -60 dB at its end.
  const decayRate = Math.log(1000) / toneSamples;
  for (let r = 0; r < spec.repetitions; r++) {
    const start = r * (toneSamples + gapSamples);
    for (let i = 0; i < toneSamples; i++) {
      const t = i / sampleRate;
      const envelope = Math.min(1, i / attack) * Math.exp(-decayRate * i);
      const wave =
        Math.sin(2 * Math.PI * spec.frequencyHz * t) * 0.75 +
        Math.sin(2 * Math.PI * spec.frequencyHz * 2 * t) * 0.25;
      out[start + i] = wave * envelope * spec.volume;
    }
  }
  return out;
}
