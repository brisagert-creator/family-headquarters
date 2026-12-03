import type { Device } from '@family-hq/shared';
import type { HouseholdRepo } from '../db/householdRepo';
import type { CastManagerClient } from './castManagerClient';

const KEY = 'keep_on_devices';
const MAX_DEVICES = 8;

export type KeepAliveDecision = 'relaunch' | 'leave' | 'skip';

/**
 * Pure decision: relaunch only when the parent opted in for this display AND the display is
 * idle (showing nothing). If another app is on screen, someone chose it: leave it alone.
 */
export function decide(device: Pick<Device, 'family_hq_running' | 'active_app' | 'state'>, keepOn: boolean): KeepAliveDecision {
  if (!keepOn) return 'skip';
  if (device.family_hq_running) return 'leave';
  if (device.state === 'unreachable') return 'leave';
  return device.active_app === 'none' ? 'relaunch' : 'leave';
}

export interface KeepAliveEvent {
  at: string;
  deviceId: string;
  outcome: string;
}

/**
 * "Keep Family HQ on this display" (follow-up from the 2026-12-03 observation that the Hub had
 * dropped the receiver overnight). Checks opted-in displays every `intervalMs` via the Cast
 * Manager; never talks to devices itself.
 */
export class KeepAlive {
  private timer: NodeJS.Timeout | null = null;
  private busy = false;
  readonly recent: KeepAliveEvent[] = [];

  constructor(
    private readonly repo: HouseholdRepo,
    private readonly client: Pick<CastManagerClient, 'status' | 'action'>,
    private readonly log: (m: string) => void = () => {},
    private readonly now: () => number = Date.now,
  ) {}

  list(): string[] {
    const v = this.repo.getSetting(KEY);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, MAX_DEVICES) : [];
  }

  set(deviceId: string, on: boolean): string[] {
    const ids = new Set(this.list());
    if (on) ids.add(deviceId);
    else ids.delete(deviceId);
    const next = [...ids].slice(0, MAX_DEVICES);
    this.repo.setSetting(KEY, next);
    return next;
  }

  /** One pass over opted-in displays. Errors are recorded, never thrown. */
  async check(): Promise<KeepAliveEvent[]> {
    if (this.busy) return [];
    this.busy = true;
    const events: KeepAliveEvent[] = [];
    try {
      for (const id of this.list()) {
        let outcome: string;
        try {
          const d = await this.client.status(id);
          const decision = decide(d, true);
          if (decision === 'relaunch') {
            const r = await this.client.action(id, 'launch');
            outcome = `relaunch: ${r.outcome}`;
            this.log(`Keep-alive: display was idle; relaunched Family HQ (${r.outcome})`);
          } else {
            outcome = `leave (${d.family_hq_running ? 'running' : d.state === 'unreachable' ? 'unreachable' : `showing ${d.active_app}`})`;
          }
        } catch (e) {
          outcome = `error: ${e instanceof Error ? e.message.slice(0, 80) : 'unknown'}`;
        }
        events.push({ at: new Date(this.now()).toISOString(), deviceId: id, outcome });
      }
    } finally {
      this.busy = false;
    }
    this.recent.push(...events);
    this.recent.splice(0, Math.max(0, this.recent.length - 20));
    return events;
  }

  start(intervalMs = 60_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.check(), intervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
