/**
 * Time-zone helpers built on Intl only (no dependency).
 * Policy (spec 05, R5.8/R5.9): a local wall-clock time that does not exist (DST gap)
 * has no instants; one that occurs twice (DST overlap) resolves to the earlier instant.
 */

export interface LocalParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(zone, f);
  }
  return f;
}

export function zonedParts(utcMs: number, zone: string): LocalParts {
  const out: Record<string, number> = {};
  for (const p of formatter(zone).formatToParts(new Date(utcMs))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return {
    year: out['year'] ?? 0,
    month: out['month'] ?? 0,
    day: out['day'] ?? 0,
    hour: out['hour'] ?? 0,
    minute: out['minute'] ?? 0,
    second: out['second'] ?? 0,
  };
}

/** Offset (ms) such that local-as-UTC = utc + offset. Seconds are truncated away by flooring utc to the second. */
export function offsetMs(utcMs: number, zone: string): number {
  const flooredUtc = Math.floor(utcMs / 1000) * 1000;
  const p = zonedParts(flooredUtc, zone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - flooredUtc;
}

export interface CivilDate {
  year: number;
  month: number;
  day: number;
}

export function formatDate(d: CivilDate): string {
  const mm = String(d.month).padStart(2, '0');
  const dd = String(d.day).padStart(2, '0');
  return `${String(d.year).padStart(4, '0')}-${mm}-${dd}`;
}

export function addDays(d: CivilDate, days: number): CivilDate {
  const t = new Date(Date.UTC(d.year, d.month - 1, d.day + days));
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

export function localDateOf(utcMs: number, zone: string): CivilDate {
  const p = zonedParts(utcMs, zone);
  return { year: p.year, month: p.month, day: p.day };
}

/**
 * All UTC instants (sorted ascending) whose local wall-clock reading in `zone`
 * is exactly date + hour:minute. Empty for a DST gap, two entries for an overlap.
 */
export function localToUtcInstants(
  zone: string,
  date: CivilDate,
  hour: number,
  minute: number,
): number[] {
  const guess = Date.UTC(date.year, date.month - 1, date.day, hour, minute, 0);
  const DAY = 24 * 3600 * 1000;
  const offsets = new Set<number>([
    offsetMs(guess - DAY, zone),
    offsetMs(guess, zone),
    offsetMs(guess + DAY, zone),
  ]);
  const found = new Set<number>();
  for (const o of offsets) {
    const candidate = guess - o;
    const p = zonedParts(candidate, zone);
    if (
      p.year === date.year &&
      p.month === date.month &&
      p.day === date.day &&
      p.hour === hour &&
      p.minute === minute &&
      p.second === 0
    ) {
      found.add(candidate);
    }
  }
  return [...found].sort((a, b) => a - b);
}
