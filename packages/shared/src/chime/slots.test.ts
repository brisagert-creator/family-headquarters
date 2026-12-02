import { describe, expect, it } from 'vitest';
import { type ChimeConfig, parseChimeConfig } from './config';
import { evaluate } from './evaluate';
import { isQuiet, nextSlot, slotsBetween } from './slots';
import { BASE_CONFIG } from './test-util';
import { localToUtcInstants } from './zone';

const cfg = (over: Partial<ChimeConfig>): ChimeConfig => ({ ...BASE_CONFIG, ...over });
const NY = 'America/New_York';

function slotsOnLocalDate(config: ChimeConfig, date: string): string[] {
  const from = Date.parse(`${date}T00:00:00Z`) - 36 * 3600_000;
  const to = Date.parse(`${date}T00:00:00Z`) + 60 * 3600_000;
  return slotsBetween(config, from, to)
    .filter((s) => s.localDate === date)
    .map((s) => s.localTime);
}

describe('R5.1 modes', () => {
  it('hourly yields 24 slots on an ordinary day', () => {
    expect(slotsOnLocalDate(cfg({ mode: 'hourly' }), '2026-06-15')).toHaveLength(24);
  });
  it('half-hour yields 48 and quarter-hour yields 96', () => {
    expect(slotsOnLocalDate(cfg({ mode: 'half-hour' }), '2026-06-15')).toHaveLength(48);
    expect(slotsOnLocalDate(cfg({ mode: 'quarter-hour' }), '2026-06-15')).toHaveLength(96);
  });
  it('custom yields exactly the listed times, deduplicated', () => {
    const c = cfg({ mode: 'custom', customTimes: ['07:30', '15:45', '07:30'] });
    expect(slotsOnLocalDate(c, '2026-06-15')).toEqual(['07:30', '15:45']);
  });
});

describe('R5.4 quiet hours', () => {
  it('window crossing midnight suppresses 22:00-06:59 slots', () => {
    const c = cfg({ quietHours: { start: '22:00', end: '07:00' } });
    const times = slotsOnLocalDate(c, '2026-06-15');
    expect(times[0]).toBe('07:00');
    expect(times.at(-1)).toBe('21:00');
    expect(times).toHaveLength(15);
  });
  it('start equal to end means no quiet hours', () => {
    expect(isQuiet(cfg({ quietHours: { start: '08:00', end: '08:00' } }), 8 * 60)).toBe(false);
  });
  it('end is exclusive', () => {
    const c = cfg({ quietHours: { start: '01:00', end: '02:00' } });
    expect(isQuiet(c, 119)).toBe(true);
    expect(isQuiet(c, 120)).toBe(false);
  });
});

describe('R5.8 DST spring-forward gap (America/New_York 2026-03-08)', () => {
  it('02:00 does not exist and has no instants', () => {
    expect(localToUtcInstants(NY, { year: 2026, month: 3, day: 8 }, 2, 0)).toEqual([]);
  });
  it('hourly skips 02:00 and yields 23 slots', () => {
    const times = slotsOnLocalDate(cfg({}), '2026-03-08');
    expect(times).toHaveLength(23);
    expect(times).not.toContain('02:00');
  });
  it('quarter-hour skips every 02:xx slot', () => {
    const times = slotsOnLocalDate(cfg({ mode: 'quarter-hour' }), '2026-03-08');
    expect(times.filter((t) => t.startsWith('02:'))).toEqual([]);
    expect(times).toHaveLength(92);
  });
  it('custom 02:30 does not fire that day, and is not shifted to 03:30', () => {
    const c = cfg({ mode: 'custom', customTimes: ['02:30'] });
    expect(slotsOnLocalDate(c, '2026-03-08')).toEqual([]);
    expect(slotsOnLocalDate(c, '2026-03-09')).toEqual(['02:30']);
  });
});

describe('R5.9 DST fall-back overlap (America/New_York 2026-11-01)', () => {
  it('01:00 maps to two instants one hour apart', () => {
    const inst = localToUtcInstants(NY, { year: 2026, month: 11, day: 1 }, 1, 0);
    expect(inst).toHaveLength(2);
    expect((inst[1] ?? 0) - (inst[0] ?? 0)).toBe(3600_000);
  });
  it('hourly fires 01:00 once, at the first (EDT) occurrence, 24 slots total', () => {
    const from = Date.parse('2026-10-31T12:00:00Z');
    const to = Date.parse('2026-11-02T12:00:00Z');
    const day = slotsBetween(cfg({}), from, to).filter((s) => s.localDate === '2026-11-01');
    expect(day).toHaveLength(24);
    const one = day.filter((s) => s.localTime === '01:00');
    expect(one).toHaveLength(1);
    expect(new Date(one[0]?.utcMs ?? 0).toISOString()).toBe('2026-11-01T05:00:00.000Z');
  });
});

describe('R5.10 day boundary', () => {
  it('a 00:00 slot belongs to the new local date', () => {
    const from = Date.parse('2026-06-15T03:30:00Z'); // 23:30 Jun 14 in New York
    const to = Date.parse('2026-06-15T04:30:00Z'); // 00:30 Jun 15
    const s = slotsBetween(cfg({}), from, to);
    expect(s).toHaveLength(1);
    expect(s[0]?.localDate).toBe('2026-06-15');
    expect(s[0]?.localTime).toBe('00:00');
  });
});

describe('R5.6/R5.7 evaluate', () => {
  const noon = Date.parse('2026-06-15T16:00:00Z'); // 12:00 EDT
  it('fires a fresh slot once, then never again', () => {
    const first = evaluate(cfg({}), noon + 5_000, noon - 10_000);
    expect(first.due.map((s) => s.localTime)).toEqual(['12:00']);
    const second = evaluate(cfg({}), noon + 5_000, first.lastFiredMs);
    expect(second.due).toEqual([]);
  });
  it('expires slots older than the catch-up window (reconnect after 3 hours)', () => {
    const r = evaluate(cfg({}), noon + 3 * 3600_000 + 5_000, noon - 10_000);
    expect(r.due.map((s) => s.localTime)).toEqual(['15:00']);
    expect(r.expired.map((s) => s.localTime)).toEqual(['12:00', '13:00', '14:00']);
  });
  it('does not replay when the clock moves backwards', () => {
    const r = evaluate(cfg({}), noon - 3600_000, noon);
    expect(r.due).toEqual([]);
    expect(r.lastFiredMs).toBe(noon);
  });
  it('disabled config consumes slots without playing them', () => {
    const r = evaluate(cfg({ enabled: false }), noon + 5_000, noon - 10_000);
    expect(r.due).toEqual([]);
    expect(r.lastFiredMs).toBe(noon + 5_000);
  });
});

describe('R5.11 time zone change', () => {
  it('switching zone does not replay slots already consumed', () => {
    const now = Date.parse('2026-06-15T16:00:05Z');
    const a = evaluate(cfg({ timeZone: 'UTC' }), now, now - 10_000);
    expect(a.due).toHaveLength(1);
    const b = evaluate(cfg({ timeZone: 'Asia/Kolkata' }), now + 1_000, a.lastFiredMs);
    expect(b.due).toEqual([]);
  });
});

describe('nextSlot', () => {
  it('returns the next hour', () => {
    const now = Date.parse('2026-06-15T16:10:00Z');
    expect(nextSlot(cfg({}), now)?.localTime).toBe('13:00');
  });
  it('returns null when disabled', () => {
    expect(nextSlot(cfg({ enabled: false }), 0)).toBeNull();
  });
});

describe('R5.2/R5.15 config validation', () => {
  it('accepts the base config', () => {
    expect(() => parseChimeConfig(BASE_CONFIG)).not.toThrow();
  });
  it.each([
    ['unknown zone', { timeZone: 'Mars/Olympus' }],
    ['repetitions 0', { repetitions: 0 }],
    ['repetitions 6', { repetitions: 6 }],
    ['fractional repetitions', { repetitions: 1.5 }],
    ['volume above 1', { volume: 1.1 }],
    ['bad quiet time', { quietHours: { start: '25:00', end: '07:00' } }],
    ['custom without times', { mode: 'custom', customTimes: [] }],
    ['unknown sound', { sound: 'airhorn' }],
  ])('rejects %s', (_name, over) => {
    expect(() => parseChimeConfig({ ...BASE_CONFIG, ...over })).toThrow();
  });
});
