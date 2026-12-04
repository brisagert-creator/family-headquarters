import { ChimeMessageSchema, type FoodSet, type HomeworkSet, SnapshotSchema, type TaskSet, type TutorialDismiss } from '@family-hq/shared';
import { playChime } from '../audio';
import type { Transport, TransportHandlers } from '../transport/types';

export const NAMESPACE = 'urn:x-cast:app.familyhq.control';
/** Bump on every receiver change so senders can tell which build the device loaded. */
export const RECEIVER_VERSION = 13;

/**
 * Receiver mode: data arrives over the Cast channel from the Cast Manager
 * (spec 03 "Receiver data path"). The page itself never calls the household server.
 */
export class CastTransport implements Transport {
  private context: cast.framework.CastReceiverContext | null = null;
  /** Sender that delivered the latest snapshot; task.set goes back to it only. */
  private snapshotSender: string | null = null;
  private touches = 0;

  start(h: TransportHandlers): void {
    h.onConnection('connecting');
    document.addEventListener('pointerdown', () => (this.touches += 1), true);

    const context = cast.framework.CastReceiverContext.getInstance();
    this.context = context;
    const options = new cast.framework.CastReceiverOptions();
    options.disableIdleTimeout = true;
    options.customNamespaces = { [NAMESPACE]: cast.framework.system.MessageType.JSON };
    // Required for touch input on smart displays without cast-media-player.
    const ui = new cast.framework.ui.UiConfig();
    ui.touchScreenOptimizedApp = true;
    options.uiConfig = ui;

    const reply = (senderId: string, data: Record<string, unknown>) =>
      context.sendCustomMessage(NAMESPACE, senderId, { v: 1, ...data });

    context.addCustomMessageListener(NAMESPACE, (ev) => {
      const data = (typeof ev.data === 'object' && ev.data !== null ? ev.data : {}) as Record<string, unknown>;
      switch (data['type']) {
        case 'snapshot': {
          // Unknown keys (e.g. the requestId PyChromecast adds) are stripped by the schema.
          const parsed = SnapshotSchema.safeParse(data);
          if (parsed.success) {
            this.snapshotSender = ev.senderId;
            h.onConnection('online');
            h.onMessage(parsed.data);
          }
          return; // no reply: snapshots are fire-and-forget
        }
        case 'chime': {
          // Scheduled chime relayed by the Cast Manager. The store plays each slotId once.
          const parsed = ChimeMessageSchema.safeParse(data);
          if (parsed.success) h.onMessage(parsed.data);
          return;
        }
        case 'ping':
          reply(ev.senderId, { type: 'ack', received: 'ping' });
          return;
        case 'capabilities':
          reply(ev.senderId, { type: 'capabilities', capabilities: this.capabilities() });
          return;
        case 'chime-test':
          void playChime().then((audio) =>
            reply(ev.senderId, { type: 'ack', received: 'chime-test', audio }),
          );
          return;
        case 'display-test':
          flashScreen();
          reply(ev.senderId, { type: 'ack', received: 'display-test' });
          return;
        default:
          reply(ev.senderId, { type: 'ack', received: 'unsupported' });
      }
    });

    context.addEventListener(cast.framework.system.EventType.SENDER_CONNECTED, (ev) => {
      // Ask for a fresh snapshot. The Cast Manager relays this to the server.
      context.sendCustomMessage(NAMESPACE, ev.senderId, { v: 1, type: 'hello' });
    });
    context.addEventListener(cast.framework.system.EventType.SENDER_DISCONNECTED, () => {
      if (context.getSenders().length === 0) {
        this.snapshotSender = null;
        h.onConnection('offline');
      }
    });

    context.start(options);
  }

  setTask(msg: TaskSet): void {
    if (this.context && this.snapshotSender) {
      this.context.sendCustomMessage(NAMESPACE, this.snapshotSender, msg);
    }
  }

  setFood(msg: FoodSet): void {
    if (this.context && this.snapshotSender) {
      this.context.sendCustomMessage(NAMESPACE, this.snapshotSender, msg);
    }
  }

  setHomework(msg: HomeworkSet): void {
    if (this.context && this.snapshotSender) {
      this.context.sendCustomMessage(NAMESPACE, this.snapshotSender, msg);
    }
  }

  dismissTutorial(msg: TutorialDismiss): void {
    if (this.context && this.snapshotSender) {
      this.context.sendCustomMessage(NAMESPACE, this.snapshotSender, msg);
    }
  }

  stop(): void {
    this.context = null;
  }

  private capabilities() {
    return {
      receiverVersion: RECEIVER_VERSION,
      screen: { width: window.innerWidth, height: window.innerHeight },
      touch: navigator.maxTouchPoints > 0 ? 'reported' : 'not-reported',
      audio: typeof window.AudioContext === 'function' ? 'api-present' : 'unavailable',
      touches: this.touches,
    };
  }
}

function flashScreen(): void {
  const el = document.createElement('div');
  el.className = 'display-test';
  el.textContent = 'Display test';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2500);
}
