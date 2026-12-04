import type { Migration } from '../migrate';

/**
 * Allows 'sweets' in food_servings. SQLite cannot change a CHECK constraint in place, so the
 * table is rebuilt: create the new table, copy every row unchanged, drop the old, rename.
 * Runs inside the migration transaction, so a failure leaves the old table untouched.
 */
export const sweets: Migration = {
  version: 4,
  name: 'sweets',
  reason: "Sweets tracking: food_servings must accept the 'sweets' item. Table rebuilt because SQLite cannot alter a CHECK constraint; all rows copied unchanged.",
  up(db) {
    db.exec(`
      CREATE TABLE food_servings_new (
        member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        local_date TEXT NOT NULL CHECK (local_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
        food_group TEXT NOT NULL CHECK (food_group IN ('fruit', 'veg', 'grains', 'protein', 'dairy', 'sweets')),
        count INTEGER NOT NULL CHECK (count BETWEEN 0 AND 20),
        PRIMARY KEY (member_id, local_date, food_group)
      );
      INSERT INTO food_servings_new (member_id, local_date, food_group, count)
        SELECT member_id, local_date, food_group, count FROM food_servings;
      DROP TABLE food_servings;
      ALTER TABLE food_servings_new RENAME TO food_servings;
      CREATE INDEX idx_food_servings_date ON food_servings(local_date);
    `);
  },
};
