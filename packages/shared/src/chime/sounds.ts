import type { ChimeSound } from './config';
import type { SynthSpec } from './synth';

/** Tone shape for each configurable sound. All values stay inside SynthSpecSchema bounds. */
const SOUNDS: Record<ChimeSound, Pick<SynthSpec, 'frequencyHz' | 'toneMs' | 'gapMs'> & { gain: number }> = {
  bell: { frequencyHz: 880, toneMs: 1100, gapMs: 300, gain: 1 },
  'soft-bell': { frequencyHz: 660, toneMs: 1400, gapMs: 400, gain: 0.7 },
  wood: { frequencyHz: 1250, toneMs: 160, gapMs: 180, gain: 0.9 },
  rising: { frequencyHz: 523, toneMs: 700, gapMs: 120, gain: 0.85 },
};

/** Synthesizer input for a chime. Volume is the user's preference scaled by the sound's gain. */
export function chimeSynthSpec(sound: ChimeSound, repetitions: number, volume: number): SynthSpec {
  const s = SOUNDS[sound];
  return {
    frequencyHz: s.frequencyHz,
    toneMs: s.toneMs,
    gapMs: s.gapMs,
    repetitions,
    volume: Math.min(1, Math.max(0, volume * s.gain)),
  };
}
