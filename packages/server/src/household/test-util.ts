import { HouseholdRepo } from '../db/householdRepo';
import { migrate, openDatabase } from '../db/migrate';
import { migrations } from '../db/migrations';
import { HouseholdService } from './service';

/** Wednesday 2026-12-02 12:00 in America/Chicago. */
export const NOON = Date.parse('2026-12-02T18:00:00Z');

/** In-memory database with the fictional demo household. */
export function makeService(now = NOON) {
  const db = openDatabase(':memory:');
  migrate(db, migrations);
  const repo = new HouseholdRepo(db);
  const service = new HouseholdService(repo, {
    timeZone: 'America/Chicago',
    householdName: 'Test',
    now: () => now,
  });
  service.seedDemo();
  return { db, repo, service };
}
