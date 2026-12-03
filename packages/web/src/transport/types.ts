import type { ServerMessage, TaskSet } from '@family-hq/shared';
import type { Connection } from '../store';

export interface TransportHandlers {
  onMessage(msg: ServerMessage): void;
  onConnection(c: Connection): void;
}

export interface Transport {
  start(h: TransportHandlers): void;
  setTask(msg: TaskSet): void;
  stop(): void;
}
