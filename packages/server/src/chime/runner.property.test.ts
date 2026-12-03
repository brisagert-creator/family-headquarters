import {
  type ChimeConfig,
  type ChimeMessage,
  CHIME_SOUNDS,
  isQuiet,
  minutesOfDay,
  slotsBetween,
} from '@family-hq/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HouseholdRepo } from '../db/householdRepo';
import { migrate, openDatabase } from '../db/migrate';
import { migrations } from '../db/migrations';
import { ChimeRunner, defaultChimeConfig } from './runner';

const HOUR = 3600_000;
const START = Date.parse('2026-03-07T12:00:00Z'); // spans the US DST change on 2026-03-08

function setup(config: Partial<ChimeConfig> = {}) {
  const db = openDatabase(':memory:');
  migrate(db, migrations);
  const repo = new HouseholdRepo(db);
  let clock = START;
  const sent: ChimeMessage[] = [];
  const make = () =>
    new ChimeRunner(repo, { defaultTimeZone: 'America/New_York', publish: (m) => sent.push(m), now: () => clock });
  const runner = make();
  const r = runner.setConfig({ ...defaultChimeConfig('America/New_York'), enabled: true, ...config });
  if (!r.ok) throw new Error(r.issues.join('; '));
  return { repo, sent, make, runner, setClock: (t: number) => (clock = t), getClock: () => clock };
}

const configArb = fc.record({
  mode: fc.constantFrom('hourly' as const, 'half-hour' as const, 'quarter-hour' as const),
  timeZone: fc.constantFrom('America/New_York', 'Europe/London', 'Asia/Kolkata', 'UTC'),
  quietHours: fc.constantFrom(
    { start: '00:00', end: '00:00' },
    { start: '21:00', end: '07:00' },
    { start: '13:00', end: '14:30' },
  ),
  sound: fc.constantFrom(...CHIME_SOUNDS),
  repetitions: fc.integer({ min: 1, max: 5 }),
});

/** A timeline step: advance the clock, then tick, optionally after a simulated restart. */
const stepArb = fc.record({
  advanceMs: fc.oneof(fc.integer({ min: 0, max: 5000 }), fc.integer({ min: 0, max: 3 * HOUR })),
  restart: fc.boolean(),
  ticks: fc.integer({ min: 1, max: 3 }), // repeated evaluation of the same instant
});

describe('ChimeRunner properties', { timeout: 30_000 }, () => {
  it('no slot is ever broadcast twice, across restarts, outages, and repeated ticks (R5.6, R5.7)', () => {
    fc.assert(
      fc.property(configArb, fc.array(stepArb, { minLength: 1, maxLength: 60 }), (cfg, steps) => {
        const t = setup(cfg);
        let runner = t.runner;
        for (const s of steps) {
          t.setClock(t.getClock() + s.advanceMs);
          if (s.restart) runner = t.make();
          for (let i = 0; i < s.ticks; i++) runner.tick();
        }
        const ids = t.sent.map((m) => m.slotId);
        expect(new Set(ids).size).toBe(ids.length);
        for (const m of t.sent) {
          // never inside quiet hours (R5.4)
          expect(isQuiet({ ...defaultChimeConfig(cfg.timeZone), ...cfg }, minutesOfDay(m.localTime))).toBe(false);
          expect(m.preview).toBe(false);
          expect(m.sound).toBe(cfg.sound);
          expect(m.repetitions).toBe(cfg.repetitions);
        }
      }),
      { numRuns: 150 },
    );
  });

  it('with regular ticks and no outages, every scheduled slot is broadcast exactly once', () => {
    fc.assert(
      // Tick intervals stay below the 60 s catch-up window, as the real 1 s timer does.
      fc.property(configArb, fc.integer({ min: 10_000, max: 55_000 }), fc.integer({ min: 2, max: 12 }), (cfg, tickMs, hours) => {
        const t = setup(cfg);
        const end = START + hours * HOUR;
        while (t.getClock() < end) {
          t.setClock(Math.min(end, t.getClock() + tickMs));
          t.runner.tick();
        }
        const expected = slotsBetween({ ...defaultChimeConfig(cfg.timeZone), ...cfg, enabled: true }, START, end).map((s) => s.id);
        expect(t.sent.map((m) => m.slotId)).toEqual(expected);
      }),
      { numRuns: 25 },
    );
  });

  it('after a long outage only a fresh slot (if any) plays; older ones are counted as expired', () => {
    const t = setup({ mode: 'hourly', quietHours: { start: '00:00', end: '00:00' }, timeZone: 'UTC' });
    t.setClock(Date.parse('2026-03-07T17:00:10Z')); // 5 hours later, 10 s after 17:00
    const restarted = t.make();
    restarted.tick();
    expect(t.sent.map((m) => m.localTime)).toEqual(['17:00']);
    expect(restarted.status().duplicatePrevention.expiredSinceStart).toBe(4); // 13:00-16:00
  });

  it('first ever start does not play slots from before installation', () => {
    const t = setup({ timeZone: 'UTC' });
    t.runner.tick();
    expect(t.sent).toEqual([]);
  });

  it('R5.12 preview plays now and does not move the cursor', () => {
    const t = setup({ timeZone: 'America/New_York' });
    const before = t.runner.status().duplicatePrevention.cursor;
    const msg = t.runner.preview();
    expect(msg).toMatchObject({ type: 'chime', preview: true, localTime: '07:00' }); // 12:00Z = 07:00 EST
    expect(t.runner.status().duplicatePrevention.cursor).toBe(before);
  });

  it('R5.15 invalid config is rejected and the previous config stays', () => {
    const t = setup({ mode: 'half-hour' });
    const r = t.runner.setConfig({ ...t.runner.getConfig(), repetitions: 9, timeZone: 'Mars/Base' });
    expect(r.ok).toBe(false);
    expect(t.runner.getConfig().mode).toBe('half-hour');
    expect(t.make().getConfig().mode).toBe('half-hour'); // persisted value unchanged too
  });

  it('R5.14 status reports next slot, last fired, zone, quiet hours, and the cursor', () => {
    const t = setup({ timeZone: 'UTC', quietHours: { start: '00:00', end: '00:00' } });
    t.setClock(Date.parse('2026-03-07T13:00:05Z'));
    t.runner.tick();
    const s = t.runner.status();
    expect(s.lastFired).toMatchObject({ localTime: '13:00', localDate: '2026-03-07' });
    expect(s.next).toMatchObject({ localTime: '14:00' });
    expect(s.timeZone).toBe('UTC');
    expect(s.duplicatePrevention.cursor).toBe('2026-03-07T13:00:05.000Z');
  });

  it('disabled by default: a fresh install never chimes', () => {
    const db = openDatabase(':memory:');
    migrate(db, migrations);
    const sent: ChimeMessage[] = [];
    let clock = START;
    const r = new ChimeRunner(new HouseholdRepo(db), { defaultTimeZone: 'UTC', publish: (m) => sent.push(m), now: () => clock });
    for (let i = 0; i < 48; i++) {
      clock += HOUR;
      r.tick();
    }
    expect(sent).toEqual([]);
  });
});
