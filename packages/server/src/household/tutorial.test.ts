import { describe, expect, it } from 'vitest';
import { CastBridge } from '../cast/bridge';
import { makeService } from './test-util';

describe('how-it-works card', () => {
  it('R1.27 shows by default', () => {
    const { service } = makeService();
    expect(service.snapshot().tutorial).toBe(true);
  });

  it('R1.28 dismissing hides it, is idempotent, and notifies once', () => {
    const { service } = makeService();
    let changes = 0;
    service.on('change', () => changes++);
    expect(service.setTutorialDismissed(true)).toEqual({ ok: true, changed: true });
    expect(service.setTutorialDismissed(true)).toEqual({ ok: true, changed: false });
    expect(service.snapshot().tutorial).toBeUndefined();
    expect(changes).toBe(1);
  });

  it('R1.28 a dismiss from the Hub (via the Cast bridge) is stored', () => {
    const { service } = makeService();
    const bridge = new CastBridge(service, 'ws://127.0.0.1:1/bridge');
    bridge.handle(JSON.stringify({ type: 'receiver', deviceId: 'd1', payload: { v: 1, type: 'tutorial.dismiss', id: 't1' } }));
    expect(service.snapshot().tutorial).toBeUndefined();
  });

  it('R1.29 showing it again brings it back', () => {
    const { service } = makeService();
    service.setTutorialDismissed(true);
    expect(service.setTutorialDismissed(false)).toEqual({ ok: true, changed: true });
    expect(service.setTutorialDismissed(false)).toEqual({ ok: true, changed: false });
    expect(service.snapshot().tutorial).toBe(true);
  });
});
