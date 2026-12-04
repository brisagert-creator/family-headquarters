import { backoffDelay, type FoodSet, type HomeworkSet, type ServerMessage, type TaskSet, type TutorialDismiss } from '@family-hq/shared';
import type { Transport, TransportHandlers } from './types';

/** Browser mode: WebSocket to the Family HQ server that served this page (R2.7). */
export class WsTransport implements Transport {
  private ws: WebSocket | null = null;
  private attempt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private h: TransportHandlers | null = null;

  constructor(private readonly url = WsTransport.defaultUrl()) {}

  static defaultUrl(): string {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  start(h: TransportHandlers): void {
    this.h = h;
    this.connect();
  }

  private connect(): void {
    if (this.stopped || !this.h) return;
    const h = this.h;
    h.onConnection('connecting');
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.attempt = 0;
      h.onConnection('online');
    };
    ws.onmessage = (ev) => {
      try {
        h.onMessage(JSON.parse(String(ev.data)) as ServerMessage);
      } catch {
        /* ignore malformed frames */
      }
    };
    ws.onclose = () => {
      if (this.stopped) return;
      h.onConnection('offline');
      this.timer = setTimeout(() => this.connect(), backoffDelay(this.attempt++, 1000, 30_000, Math.random()));
    };
  }

  setTask(msg: TaskSet): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
    // otherwise the optimistic change expires and is reverted (R2.6)
  }

  setFood(msg: FoodSet): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  setHomework(msg: HomeworkSet): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  dismissTutorial(msg: TutorialDismiss): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.ws?.close();
  }
}
