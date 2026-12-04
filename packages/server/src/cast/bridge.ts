import { backoffDelay, type ChimeMessage, parseClientMessage, type Snapshot } from '@family-hq/shared';
import WebSocket from 'ws';
import type { HouseholdService } from '../household/service';

export type BridgeState = 'connecting' | 'connected' | 'disconnected' | 'stopped';

/**
 * Link to the Cast Manager's /bridge WebSocket (spec 03 "Receiver data path").
 * Publishes snapshots to receivers and applies task.set events coming back from them.
 * Never talks to Cast devices itself.
 */
export class CastBridge {
  state: BridgeState = 'disconnected';
  private ws: WebSocket | null = null;
  private attempt = 0;
  private timer: NodeJS.Timeout | null = null;
  private readonly onChange = () => this.publishSnapshot();

  constructor(
    private readonly service: HouseholdService,
    private readonly url: string,
    private readonly log: (msg: string) => void = () => {},
  ) {}

  start(): void {
    this.service.on('change', this.onChange);
    this.connect();
  }

  stop(): void {
    this.state = 'stopped';
    this.service.off('change', this.onChange);
    if (this.timer) clearTimeout(this.timer);
    this.ws?.close();
  }

  private connect(): void {
    if (this.state === 'stopped') return;
    this.state = 'connecting';
    const ws = new WebSocket(this.url, { handshakeTimeout: 5000 });
    this.ws = ws;
    ws.on('open', () => {
      this.state = 'connected';
      this.attempt = 0;
      this.log('Cast bridge connected');
      this.publishSnapshot();
    });
    ws.on('message', (data) => this.handle(data.toString()));
    ws.on('error', () => {}); // 'close' follows; avoid noisy stack traces when Cast Manager is off
    ws.on('close', () => {
      if (this.state === 'stopped') return;
      if (this.state === 'connected') this.log('Cast bridge disconnected');
      this.state = 'disconnected';
      const delay = backoffDelay(this.attempt++, 1000, 30_000, Math.random());
      this.timer = setTimeout(() => this.connect(), delay);
    });
  }

  publishSnapshot(): void {
    this.publish(this.service.snapshot());
  }

  /**
   * Relay a message to receivers. Dropped (not queued) while disconnected: a chime that cannot
   * be delivered now must not play later (at-most-once, R5.7).
   */
  publish(payload: Snapshot | ChimeMessage): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ type: 'publish', payload }));
    return true;
  }

  /** Exposed for tests. */
  handle(raw: string): void {
    let msg: unknown;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (typeof msg !== 'object' || msg === null || (msg as { type?: unknown }).type !== 'receiver') {
      return; // 'published' acks and errors need no action
    }
    const parsed = parseClientMessage(JSON.stringify((msg as { payload?: unknown }).payload));
    if (!parsed.ok) return;
    if (parsed.value.type === 'hello') {
      this.publishSnapshot();
      return;
    }
    const m = parsed.value;
    const r =
      m.type === 'food.set'
        ? this.service.setFood(m)
        : m.type === 'homework.set'
          ? this.service.setHomework(m)
          : m.type === 'tutorial.dismiss'
            ? this.service.setTutorialDismissed(true)
            : this.service.setTask(m);
    // On a change the 'change' listener publishes. Otherwise republish so the receiver can
    // drop its optimistic state (the receiver has no task.result channel).
    if (!(r.ok && r.changed)) this.publishSnapshot();
  }
}
