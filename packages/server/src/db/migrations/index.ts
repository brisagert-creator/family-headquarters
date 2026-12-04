import type { Migration } from '../migrate';
import { initial } from './001_initial';
import { food } from './002_food';
import { homework } from './003_homework';

/** Ordered, contiguous from version 1. */
export const migrations: readonly Migration[] = [initial, food, homework];
