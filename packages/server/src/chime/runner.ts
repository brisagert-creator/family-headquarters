import {
  type ChimeConfig,
  ChimeConfigSchema,
  type ChimeMessage,
  DEFAULT_CATCH_UP_MS,
  evaluate,
  nextSlot,
  type Slot,
  zonedParts,
} from '@family-hq/shared';
import type { HouseholdRepo } from '../db/householdRepo';

const KEY_CONFIG = 'chime_config';
const KEY_CURSOR = 'chime_cursor_ms';
const KEY_LAST = 'chime_last_fired';

export interface LastFired {
  slotId: string;
  localTime: string;
  localDate: string;
  firedAt: string;
}

export interface SchedulerStatus {
  enabled: boolean;
  mode: ChimeConfig['mode'];
  timeZone: string;
  quietHours: ChimeConfig['quietHours'];
  next: { slotId: string; localDate: string; localTime: string; at: string } | null;
  lastFired: LastFired | null;
  duplicatePrevention: {
    /** Slots at or before this instant are never played again. Persisted before each broadcast. */
    cursor: string;
    catchUpWindowSeconds: number;
    /** Slots skipped because they were older than the catch-up window (e.g. after an outage). */
    expiredSinceStart: number;
  };
  running: boolean;
}

export type SetConfigResult = { ok: true; config: ChimeConfig } | { ok: false; issues: string[] };

export interface ChimeRunnerOptions {
  defaultTimeZone: string;
  publish: (msg: ChimeMessage) => void;
  now?: () => number;
  catchUpMs?: number;
}

/** Off until a parent turns it on; quiet overnight by default. */
export function defaultChimeConfig(timeZone: string): ChimeConfig {
  return {
    enabled: false,
    mode: 'hourly',
    customTimes: [],
    timeZone,
    quietHours: { start: '21:00', end: '07:00' },
    sound: 'bell',
    repetitions: 1,
    volume: 0.6,
  };
}

/**
 * Drives the pure scheduler (spec 05) with a clock and persistence (task 5.6).
 * At-most-once delivery: the cursor is saved before a chime is broadcast, so a crash or
 * reconnect can lose a chime but never replay one (R5.6, R5.7).
 */
export class ChimeRunner {
  private readonly now: () => number;
  private readonly catchUpMs: number;
  private timer: NodeJS.Timeout | null = null;
  private expired = 0;
  private config: ChimeConfig;
  /** Cached instant of the first slot after the cursor; undefined = recompute. */
  private nextDueMs: number | undefined;

  constructor(
    private readonly repo: HouseholdRepo,
    private readonly opts: ChimeRunnerOptions,
  ) {
    this.now = opts.now ?? Date.now;
    this.catchUpMs = opts.catchUpMs ?? DEFAULT_CATCH_UP_MS;
    const stored = ChimeConfigSchema.safeParse(repo.getSetting(KEY_CONFIG));
    this.config = stored.success ? stored.data : defaultChimeConfig(opts.defaultTimeZone);
    // First run: start from now, so slots from before Family HQ was installed never play.
    if (typeof repo.getSetting(KEY_CURSOR) !== 'number') repo.setSetting(KEY_CURSOR, this.now());
  }

  getConfig(): ChimeConfig {
    return structuredClone(this.config);
  }

  /** Validates and saves. Invalid input leaves the previous config in place (R5.15). */
  setConfig(input: unknown): SetConfigResult {
    const parsed = ChimeConfigSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, issues: parsed.error.issues.map((i) => `${i.path.join('.') || 'config'}: ${i.message}`) };
    }
    const wasEnabled = this.config.enabled;
    this.config = parsed.data;
    this.repo.setSetting(KEY_CONFIG, parsed.data);
    // Turning chimes on starts fresh: a slot from just before the switch must not play.
    if (!wasEnabled && parsed.data.enabled) this.repo.setSetting(KEY_CURSOR, this.now());
    this.nextDueMs = undefined;
    // The cursor is an absolute instant, so a time zone change neither replays nor suppresses (R5.11).
    return { ok: true, config: this.getConfig() };
  }

  private cursor(): number {
    const c = this.repo.getSetting(KEY_CURSOR);
    return typeof c === 'number' ? c : this.now();
  }

  /** One scheduler step. Returns the slots broadcast. Safe to call any number of times. */
  tick(): Slot[] {
    const now = this.now();
    const before = this.cursor();
    // Fast path: no slot exists in (cursor, now] until the next slot's instant, so there is
    // nothing to evaluate and nothing to persist. (A full evaluation costs ~1,700 Intl calls.)
    if (this.nextDueMs === undefined || (now >= before && this.nextDueMs <= before)) {
      this.nextDueMs = this.config.enabled ? (nextSlot(this.config, before)?.utcMs ?? Number.POSITIVE_INFINITY) : Number.POSITIVE_INFINITY;
    }
    if (now >= before && now < this.nextDueMs) return [];
    const r = evaluate(this.config, now, before, this.catchUpMs);
    if (r.lastFiredMs !== before) this.repo.setSetting(KEY_CURSOR, r.lastFiredMs);
    this.nextDueMs = undefined;
    this.expired += r.expired.length;
    for (const slot of r.due) {
      const last: LastFired = {
        slotId: slot.id,
        localTime: slot.localTime,
        localDate: slot.localDate,
        firedAt: new Date(now).toISOString(),
      };
      this.repo.setSetting(KEY_LAST, last);
      this.opts.publish(this.message(slot.id, slot.localTime, false));
    }
    return r.due;
  }

  /** Plays one chime now with the current settings. Never touches the cursor (R5.12). */
  preview(): ChimeMessage {
    const now = this.now();
    const p = zonedParts(now, this.config.timeZone);
    const hhmm = `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
    const msg = this.message(`preview|${new Date(now).toISOString()}`, hhmm, true);
    this.opts.publish(msg);
    return msg;
  }

  private message(slotId: string, localTime: string, preview: boolean): ChimeMessage {
    return {
      v: 1,
      type: 'chime',
      slotId,
      localTime,
      sound: this.config.sound,
      repetitions: this.config.repetitions,
      volume: this.config.volume,
      preview,
    };
  }

  status(): SchedulerStatus {
    const next = nextSlot(this.config, this.now());
    const last = this.repo.getSetting(KEY_LAST) as LastFired | undefined;
    return {
      enabled: this.config.enabled,
      mode: this.config.mode,
      timeZone: this.config.timeZone,
      quietHours: this.config.quietHours,
      next: next
        ? { slotId: next.id, localDate: next.localDate, localTime: next.localTime, at: new Date(next.utcMs).toISOString() }
        : null,
      lastFired: last ?? null,
      duplicatePrevention: {
        cursor: new Date(this.cursor()).toISOString(),
        catchUpWindowSeconds: this.catchUpMs / 1000,
        expiredSinceStart: this.expired,
      },
      running: this.timer !== null,
    };
  }

  start(intervalMs = 1000): void {
    if (this.timer) return;
    this.tick();
    this.timer = setInterval(() => {
      try {
        this.tick();
      } catch (e) {
        console.error('chime scheduler tick failed:', e instanceof Error ? e.message : e);
      }
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
