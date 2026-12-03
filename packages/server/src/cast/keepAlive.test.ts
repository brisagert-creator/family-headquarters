import { type Device, DEVICE_STATES } from '@family-hq/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HouseholdRepo } from '../db/householdRepo';
import { migrate, openDatabase } from '../db/migrate';
import { migrations } from '../db/migrations';
import { decide, KeepAlive } from './keepAlive';

const deviceArb = fc.record({
  family_hq_running: fc.boolean(),
  active_app: fc.constantFrom('family_hq' as const, 'none' as const, 'other' as const, 'unknown' as const),
  state: fc.constantFrom(...DEVICE_STATES),
});

function repo() {
  const db = openDatabase(':memory:');
  migrate(db, migrations);
  return new HouseholdRepo(db);
}

const device = (over: Partial<Device>): Device => ({
  id: 'sim-kitchen',
  friendly_name: 'Simulated Kitchen Display',
  model: null,
  source: 'simulated',
  state: 'connected',
  family_hq_running: false,
  last_heartbeat: null,
  last_error: null,
  capabilities: {},
  active_app: 'none',
  keep_on: false,
  ...over,
});

describe('keep-alive', () => {
  it('property: relaunches only when opted in AND the display shows nothing', () => {
    fc.assert(
      fc.property(deviceArb, fc.boolean(), (d, keepOn) => {
        const r = decide(d, keepOn);
        if (r === 'relaunch') {
          expect(keepOn).toBe(true);
          expect(d.active_app).toBe('none');
          expect(d.family_hq_running).toBe(false);
          expect(d.state).not.toBe('unreachable');
        }
        if (d.active_app === 'other' || d.active_app === 'unknown') expect(r).not.toBe('relaunch');
        if (!keepOn) expect(r).toBe('skip');
      }),
    );
  });

  it('relaunches an idle display once per check, leaves other apps alone, survives errors', async () => {
    const launches: string[] = [];
    const statuses: Record<string, Device | Error> = {
      'sim-kitchen': device({ active_app: 'none' }),
      'sim-hallway': device({ id: 'sim-hallway', active_app: 'other' }),
      'sim-broken': new Error('Cast Manager unavailable. Is it running?'),
    };
    const ka = new KeepAlive(repo(), {
      status: async (id) => {
        const s = statuses[id];
        if (s instanceof Error) throw s;
        if (!s) throw new Error('missing');
        return s;
      },
      action: async (id) => {
        launches.push(id);
        return { device_id: id, source: 'simulated', outcome: 'launched' };
      },
    });
    ka.set('sim-kitchen', true);
    ka.set('sim-hallway', true);
    ka.set('sim-broken', true);
    const events = await ka.check();
    expect(launches).toEqual(['sim-kitchen']);
    expect(events.map((e) => e.outcome)).toEqual([
      'relaunch: launched',
      'leave (showing other)',
      'error: Cast Manager unavailable. Is it running?',
    ]);
    ka.set('sim-kitchen', false);
    expect(ka.list()).toEqual(['sim-hallway', 'sim-broken']);
  });
});
