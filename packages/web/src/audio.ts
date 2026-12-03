import { type ChimeSound, chimeSynthSpec, synthesize } from '@family-hq/shared';

let ctx: AudioContext | null = null;

export interface ChimeAttempt {
  /** AudioContext state after trying to resume. "running" means playback was scheduled. */
  contextState: string;
  started: boolean;
}

/**
 * Play a synthesized chime. "started" only means audio was scheduled; whether anyone heard it is
 * unverifiable from here (hardware-integration steering). In a desktop browser the context stays
 * "suspended" until the page has been clicked once (autoplay policy).
 */
export async function playChime(sound: ChimeSound = 'bell', repetitions = 1, volume = 0.6): Promise<ChimeAttempt> {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
    const samples = synthesize(chimeSynthSpec(sound, repetitions, volume), ctx.sampleRate);
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.copyToChannel(samples, 0);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start();
    return { contextState: ctx.state, started: ctx.state === 'running' };
  } catch {
    return { contextState: ctx?.state ?? 'unavailable', started: false };
  }
}
