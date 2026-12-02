import { type ChimeConfig, minutesOfDay } from './config';
import {
  addDays,
  type CivilDate,
  formatDate,
  localDateOf,
  localToUtcInstants,
} from './zone';

export interface Slot {
  /** Stable id: `${zone}|${localDate}T${localTime}`. Unique per local wall-clock time. */
  id: string;
  utcMs: number;
  localDate: string;
  localTime: string;
}

/** Longest range slotsBetween will enumerate. Callers needing more must page. */
export const MAX_SPAN_MS = 31 * 24 * 3600 * 1000;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function localTimesForMode(config: ChimeConfig): number[] {
  switch (config.mode) {
    case 'hourly':
      return Array.from({ length: 24 }, (_, i) => i * 60);
    case 'half-hour':
      return Array.from({ length: 48 }, (_, i) => i * 30);
    case 'quarter-hour':
      return Array.from({ length: 96 }, (_, i) => i * 15);
    case 'custom':
      return [...new Set(config.customTimes.map(minutesOfDay))].sort((a, b) => a - b);
  }
}

/** True when `minutes` (since local midnight) falls in the quiet window [start, end). */
export function isQuiet(config: ChimeConfig, minutes: number): boolean {
  const start = minutesOfDay(config.quietHours.start);
  const end = minutesOfDay(config.quietHours.end);
  if (start === end) return false;
  if (start < end) return minutes >= start && minutes < end;
  return minutes >= start || minutes < end;
}

/**
 * Slots with UTC instant in (fromMs, toMs], ascending, with no duplicates.
 * Quiet-hour slots are excluded. DST gaps are skipped; overlaps yield the first occurrence.
 */
export function slotsBetween(config: ChimeConfig, fromMs: number, toMs: number): Slot[] {
  if (!(toMs > fromMs)) return [];
  if (toMs - fromMs > MAX_SPAN_MS) {
    throw new RangeError('slotsBetween span exceeds MAX_SPAN_MS');
  }
  const zone = config.timeZone;
  const times = localTimesForMode(config).filter((m) => !isQuiet(config, m));
  const first: CivilDate = addDays(localDateOf(fromMs, zone), -1);
  const last: CivilDate = addDays(localDateOf(toMs, zone), 1);
  const out: Slot[] = [];
  const seen = new Set<string>();
  for (let d = first, guard = 0; guard < 64; d = addDays(d, 1), guard++) {
    const dateStr = formatDate(d);
    for (const m of times) {
      const hour = Math.floor(m / 60);
      const minute = m % 60;
      const instant = localToUtcInstants(zone, d, hour, minute)[0];
      if (instant === undefined) continue; // DST gap: skipped (R5.8)
      if (instant <= fromMs || instant > toMs) continue;
      const localTime = `${pad(hour)}:${pad(minute)}`;
      const id = `${zone}|${dateStr}T${localTime}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ id, utcMs: instant, localDate: dateStr, localTime });
    }
    if (formatDate(d) === formatDate(last)) break;
  }
  return out.sort((a, b) => a.utcMs - b.utcMs);
}

/** Next slot strictly after `nowMs`, searching up to 14 days ahead. */
export function nextSlot(config: ChimeConfig, nowMs: number): Slot | null {
  if (!config.enabled) return null;
  const DAY = 24 * 3600 * 1000;
  for (let i = 0; i < 14; i++) {
    const from = nowMs + i * DAY;
    const found = slotsBetween(config, from, from + DAY)[0];
    if (found) return found;
  }
  return null;
}
