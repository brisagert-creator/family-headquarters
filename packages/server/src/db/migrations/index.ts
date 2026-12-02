import type { Migration } from '../migrate';
import { initial } from './001_initial';

/** Ordered, contiguous from version 1. */
export const migrations: readonly Migration[] = [initial];
