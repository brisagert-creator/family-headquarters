import type { ChimeConfig } from './config';
import { MAX_SPAN_MS, type Slot, slotsBetween } from './slots';

/** A due slot older than this at evaluation time is expired, not played (R5.7). */
export const DEFAULT_CATCH_UP_MS = 60_000;

export interface EvaluationResult {
  /** Slots to play now, ascending. */
  due: Slot[];
  /** Slots that passed while nothing evaluated and are too old to play. */
  expired: Slot[];
  /** New persisted cursor. Slots at or before it are never returned again. */
  lastFiredMs: number;
}

/**
 * Pure scheduler step. All slots in (lastFiredMs, nowMs] are consumed: fresh ones are due,
 * older ones expired. Calling again with the returned cursor yields nothing (R5.6).
 * If the clock moved backwards (nowMs < lastFiredMs) nothing is returned and the cursor is kept.
 */
export function evaluate(
  config: ChimeConfig,
  nowMs: number,
  lastFiredMs: number,
  catchUpMs: number = DEFAULT_CATCH_UP_MS,
): EvaluationResult {
  if (nowMs <= lastFiredMs) return { due: [], expired: [], lastFiredMs };
  if (!config.enabled) return { due: [], expired: [], lastFiredMs: nowMs };

  const from = Math.max(lastFiredMs, nowMs - MAX_SPAN_MS);
  const slots = slotsBetween(config, from, nowMs);
  const due: Slot[] = [];
  const expired: Slot[] = [];
  for (const s of slots) {
    (nowMs - s.utcMs <= catchUpMs ? due : expired).push(s);
  }
  return { due, expired, lastFiredMs: nowMs };
}
