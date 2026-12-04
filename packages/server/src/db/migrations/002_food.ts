import type { Migration } from '../migrate';

export const food: Migration = {
  version: 2,
  name: 'food',
  reason:
    'Food-group tracking: per-member plan (age band and daily goals) and per-day serving counts. New tables only; existing rows are not touched.',
  up(db) {
    db.exec(`
      CREATE TABLE food_plans (
        member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
        plan_json TEXT NOT NULL
      );

      CREATE TABLE food_servings (
        member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        local_date TEXT NOT NULL CHECK (local_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
        food_group TEXT NOT NULL CHECK (food_group IN ('fruit', 'veg', 'grains', 'protein', 'dairy')),
        count INTEGER NOT NULL CHECK (count BETWEEN 0 AND 20),
        PRIMARY KEY (member_id, local_date, food_group)
      );

      CREATE INDEX idx_food_servings_date ON food_servings(local_date);
    `);
  },
};
