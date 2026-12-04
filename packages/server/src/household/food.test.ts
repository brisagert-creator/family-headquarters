import { defaultFoodGoals, defaultFoodPlan, FOOD_GROUPS, MAX_SERVINGS } from '@family-hq/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CastBridge } from '../cast/bridge';
import { makeService } from './test-util';

describe('food tracking', () => {
  it('children get food groups by default even with no saved plan; a saved "off" wins', () => {
    const { service, repo } = makeService();
    repo.insertMember({ id: 'm-new', displayName: 'Robin', avatar: 'panda', color: '#2f80ed', role: 'child' });
    repo.insertMember({ id: 'm-adult', displayName: 'Casey', avatar: 'owl', color: '#112233', role: 'parent' });
    let snap = service.snapshot();
    expect(snap.members.find((m) => m.id === 'm-new')?.food?.length).toBe(5);
    expect(snap.members.find((m) => m.id === 'm-adult')?.food).toBeUndefined();
    expect(service.setFood({ memberId: 'm-new', group: 'veg', count: 1 }).ok).toBe(true);
    repo.setFoodPlan('m-new', defaultFoodPlan('4-8', false));
    snap = service.snapshot();
    expect(snap.members.find((m) => m.id === 'm-new')?.food).toBeUndefined();
    expect(service.setFood({ memberId: 'm-new', group: 'veg', count: 2 }).ok).toBe(false);
  });

  it('demo kids have food plans; the parent does not', () => {
    const { service } = makeService();
    const snap = service.snapshot();
    expect(snap.members.find((m) => m.id === 'm-alex')?.food?.map((f) => f.goal)).toEqual(
      FOOD_GROUPS.map((g) => defaultFoodGoals('4-8')[g]),
    );
    expect(snap.members.find((m) => m.id === 'm-morgan')?.food).toBeUndefined();
  });

  it('property: any sequence of sets ends with the last value per group; only tracked members change; counts stay in bounds', () => {
    const opArb = fc.record({
      memberId: fc.constantFrom('m-alex', 'm-sam', 'm-morgan', 'm-nobody'),
      group: fc.constantFrom(...FOOD_GROUPS),
      count: fc.integer({ min: 0, max: MAX_SERVINGS }),
    });
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 40 }), (ops) => {
        const { service } = makeService();
        const model = new Map<string, number>();
        for (const op of ops) {
          const r = service.setFood(op);
          const tracked = op.memberId === 'm-alex' || op.memberId === 'm-sam';
          expect(r.ok).toBe(tracked);
          if (tracked) model.set(`${op.memberId}|${op.group}`, op.count);
        }
        for (const m of service.snapshot().members) {
          for (const f of m.food ?? []) {
            expect(f.count).toBe(model.get(`${m.id}|${f.group}`) ?? 0);
            expect(f.count).toBeGreaterThanOrEqual(0);
            expect(f.count).toBeLessThanOrEqual(MAX_SERVINGS);
          }
        }
      }),
      { numRuns: 80 },
    );
  });

  it('setting the same value twice changes nothing the second time (duplicate delivery)', () => {
    const { service } = makeService();
    let changes = 0;
    service.on('change', () => changes++);
    expect(service.setFood({ memberId: 'm-sam', group: 'veg', count: 2 })).toEqual({ ok: true, changed: true });
    expect(service.setFood({ memberId: 'm-sam', group: 'veg', count: 2 })).toEqual({ ok: true, changed: false });
    expect(changes).toBe(1);
  });

  it('counts are per day: a new day starts at zero', () => {
    let now = Date.parse('2026-12-02T18:00:00Z');
    const { service } = makeService();
    // makeService fixes the clock; build a second one sharing the same repo but a later clock
    service.setFood({ memberId: 'm-alex', group: 'fruit', count: 3 });
    expect(service.snapshot().members.find((m) => m.id === 'm-alex')?.food?.[0]?.count).toBe(3);
    now += 24 * 3600_000;
    const next = makeService(now).service;
    expect(next.snapshot().members.find((m) => m.id === 'm-alex')?.food?.[0]?.count).toBe(0);
  });

  it('food.set from the Hub (via the Cast bridge) is applied; invalid ones are ignored', () => {
    const { service } = makeService();
    const bridge = new CastBridge(service, 'ws://127.0.0.1:1/bridge');
    const ev = (payload: unknown) => JSON.stringify({ type: 'receiver', deviceId: 'd1', payload });
    bridge.handle(ev({ v: 1, type: 'food.set', id: 'f1', memberId: 'm-alex', group: 'dairy', count: 1 }));
    bridge.handle(ev({ v: 1, type: 'food.set', id: 'f2', memberId: 'm-alex', group: 'candy', count: 1 }));
    bridge.handle(ev({ v: 1, type: 'food.set', id: 'f3', memberId: 'm-alex', group: 'fruit', count: 99 }));
    const food = service.snapshot().members.find((m) => m.id === 'm-alex')?.food ?? [];
    expect(food.find((f) => f.group === 'dairy')?.count).toBe(1);
    expect(food.find((f) => f.group === 'fruit')?.count).toBe(0);
  });
});

describe('sweets and over-goal highlights', () => {
  const alex = (service: ReturnType<typeof makeService>['service']) => service.snapshot().members.find((m) => m.id === 'm-alex');

  it('R1.24 sweets start at 0 with the default limit and become at-limit, then over', () => {
    const { service } = makeService();
    expect(alex(service)?.sweets).toEqual({ count: 0, limit: 3, level: 'ok' });
    expect(service.setFood({ memberId: 'm-alex', group: 'sweets', count: 3 }).ok).toBe(true);
    expect(alex(service)?.sweets).toEqual({ count: 3, limit: 3, level: 'at-limit' });
    service.setFood({ memberId: 'm-alex', group: 'sweets', count: 4 });
    expect(alex(service)?.sweets?.level).toBe('over');
  });

  it('R1.25 groups get warnAbove from the over-percent; vegetables never warn', () => {
    const { service } = makeService();
    const food = alex(service)?.food ?? [];
    const fruit = food.find((f) => f.group === 'fruit');
    expect(fruit?.warnAbove).toBe(Math.floor((fruit?.goal ?? 0) * 1.5));
    expect(food.find((f) => f.group === 'veg')?.warnAbove).toBeNull();
  });

  it('R1.26 a plan saved before sweets existed still loads with defaults', () => {
    const { service, repo } = makeService();
    repo.setFoodPlan('m-sam', { ...defaultFoodPlan('9-13'), sweetsLimit: 1, overPercent: 20 });
    const sam = service.snapshot().members.find((m) => m.id === 'm-sam');
    expect(sam?.sweets?.limit).toBe(1);
    const fruit = sam?.food?.find((f) => f.group === 'fruit');
    expect(fruit?.warnAbove).toBe(Math.floor((fruit?.goal ?? 0) * 1.2));
  });
});
