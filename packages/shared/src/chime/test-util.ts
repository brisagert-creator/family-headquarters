import fc from 'fast-check';
import { type ChimeConfig, CHIME_MODES, CHIME_SOUNDS } from './config';

export const ZONES = [
  'UTC',
  'America/New_York',
  'Europe/London',
  'Australia/Lord_Howe',
  'Asia/Kolkata',
  'Pacific/Auckland',
  'America/Sao_Paulo',
  'Asia/Kathmandu',
] as const;

export const BASE_CONFIG: ChimeConfig = {
  enabled: true,
  mode: 'hourly',
  customTimes: [],
  timeZone: 'America/New_York',
  quietHours: { start: '00:00', end: '00:00' },
  sound: 'bell',
  repetitions: 1,
  volume: 0.5,
};

export const timeArb: fc.Arbitrary<string> = fc
  .tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }))
  .map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);

export const configArb: fc.Arbitrary<ChimeConfig> = fc
  .record({
    enabled: fc.constant(true),
    mode: fc.constantFrom(...CHIME_MODES),
    customTimes: fc.array(timeArb, { minLength: 1, maxLength: 12 }),
    timeZone: fc.constantFrom(...ZONES),
    quietHours: fc.record({ start: timeArb, end: timeArb }),
    sound: fc.constantFrom(...CHIME_SOUNDS),
    repetitions: fc.integer({ min: 1, max: 5 }),
    volume: fc.double({ min: 0, max: 1, noNaN: true }),
  })
  .map((c) => c as ChimeConfig);

/** Instants through 2026-2027, covering DST transitions in the listed zones. */
export const instantArb: fc.Arbitrary<number> = fc.integer({
  min: Date.UTC(2026, 0, 1),
  max: Date.UTC(2027, 0, 1),
});
