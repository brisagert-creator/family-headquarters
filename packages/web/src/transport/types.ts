import type { FoodSet, HomeworkSet, ServerMessage, TaskSet, TutorialDismiss } from '@family-hq/shared';
import type { Connection } from '../store';

export interface TransportHandlers {
  onMessage(msg: ServerMessage): void;
  onConnection(c: Connection): void;
}

export interface Transport {
  start(h: TransportHandlers): void;
  setTask(msg: TaskSet): void;
  setFood(msg: FoodSet): void;
  setHomework(msg: HomeworkSet): void;
  dismissTutorial(msg: TutorialDismiss): void;
  stop(): void;
}
