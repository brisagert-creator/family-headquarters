import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CastBridge } from '../cast/bridge';
import { HouseholdAdmin } from './admin';
import { HouseholdService } from './service';
import { loadTemplates } from './templates';
import { makeService, NOON } from './test-util';

const noTemplates = loadTemplates('does-not-exist');

describe('homework', () => {
  it('demo homework shows on the kids\' cards, due today first', () => {
    const { service } = makeService();
    const alex = service.snapshot().members.find((m) => m.id === 'm-alex');
    expect(alex?.homework?.map((h) => [h.title, h.status])).toEqual([
      ['Spelling words', 'today'],
      ['Math worksheet p. 12', 'tomorrow'],
    ]);
    expect(service.snapshot().members.find((m) => m.id === 'm-morgan')?.homework).toBeUndefined();
  });

  it('property: any sequence of done/undone ends at the last value; unknown ids change nothing', () => {
    const opArb = fc.record({ homeworkId: fc.constantFrom('h-demo-1', 'h-demo-2', 'h-demo-3', 'h-nope'), done: fc.boolean() });
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 30 }), (ops) => {
        const { service } = makeService();
        const model = new Map<string, boolean>();
        for (const op of ops) {
          const r = service.setHomework(op);
          expect(r.ok).toBe(op.homeworkId !== 'h-nope');
          if (r.ok) model.set(op.homeworkId, op.done);
        }
        for (const m of service.snapshot().members) {
          for (const h of m.homework ?? []) {
            expect(h.status === 'done').toBe(model.get(h.id) ?? false);
          }
        }
      }),
      { numRuns: 60 },
    );
  });

  it('done items show today and disappear tomorrow; open ones become overdue', () => {
    const { service, repo } = makeService();
    service.setHomework({ homeworkId: 'h-demo-1', done: true });
    expect(service.snapshot().members.find((m) => m.id === 'm-alex')?.homework?.find((h) => h.id === 'h-demo-1')?.status).toBe('done');
    const tomorrow = new HouseholdService(repo, {
      timeZone: 'America/Chicago',
      householdName: 'Test',
      now: () => NOON + 2 * 86_400_000,
    });
    const alex = tomorrow.snapshot().members.find((m) => m.id === 'm-alex');
    expect(alex?.homework?.map((h) => [h.id, h.status])).toEqual([['h-demo-2', 'overdue']]);
  });

  it('parents add and remove homework; invalid input is rejected and changes nothing', () => {
    const { service, repo } = makeService();
    const admin = new HouseholdAdmin(repo, service, noTemplates);
    const added = admin.addHomework({ memberId: 'm-sam', title: 'Science poster', subject: 'science', due: '2026-12-04' });
    expect(service.snapshot().members.find((m) => m.id === 'm-sam')?.homework?.some((h) => h.id === added.id)).toBe(true);
    const before = JSON.stringify(admin.listHomework('2026-12-02'));
    for (const bad of [
      { memberId: 'm-nobody', title: 'X', subject: 'math', due: '2026-12-04' },
      { memberId: 'm-sam', title: '', subject: 'math', due: '2026-12-04' },
      { memberId: 'm-sam', title: 'X', subject: 'gym', due: '2026-12-04' },
      { memberId: 'm-sam', title: 'X', subject: 'math', due: '2026-02-30' },
      { memberId: 'm-sam', title: 'X', subject: 'math', due: '2026-12-04', extra: 1 },
    ]) {
      expect(() => admin.addHomework(bad)).toThrow();
    }
    expect(JSON.stringify(admin.listHomework('2026-12-02'))).toBe(before);
    admin.removeHomework(added.id);
    expect(() => admin.removeHomework(added.id)).toThrow();
  });

  it('homework.set from the Hub via the Cast bridge is applied', () => {
    const { service } = makeService();
    const bridge = new CastBridge(service, 'ws://127.0.0.1:1/bridge');
    bridge.handle(JSON.stringify({ type: 'receiver', deviceId: 'd1', payload: { v: 1, type: 'homework.set', id: 'x', homeworkId: 'h-demo-3', done: true } }));
    expect(service.snapshot().members.find((m) => m.id === 'm-sam')?.homework?.[0]?.status).toBe('done');
  });
});
