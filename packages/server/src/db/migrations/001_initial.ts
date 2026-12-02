import type { Migration } from '../migrate';

export const initial: Migration = {
  version: 1,
  name: 'initial',
  reason: 'Base schema for members, routines, tasks, completions, announcements, and settings.',
  up(db) {
    db.exec(`
      CREATE TABLE members (
        id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 40),
        display_name_key TEXT NOT NULL UNIQUE,
        avatar TEXT NOT NULL,
        color TEXT NOT NULL CHECK (color GLOB '#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]'),
        role TEXT NOT NULL CHECK (role IN ('parent', 'child', 'guest'))
      );

      CREATE TABLE routines (
        id TEXT PRIMARY KEY,
        member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        recurrence_json TEXT NOT NULL
      );

      CREATE TABLE tasks (
        id TEXT PRIMARY KEY,
        routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        title TEXT NOT NULL,
        icon TEXT
      );

      CREATE TABLE completions (
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        local_date TEXT NOT NULL CHECK (local_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
        PRIMARY KEY (task_id, member_id, local_date)
      );

      CREATE TABLE announcements (
        id TEXT PRIMARY KEY,
        body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 500),
        created_at TEXT NOT NULL
      );

      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL
      );

      CREATE INDEX idx_routines_member ON routines(member_id);
      CREATE INDEX idx_tasks_routine ON tasks(routine_id);
      CREATE INDEX idx_completions_date ON completions(local_date);
    `);
  },
};
