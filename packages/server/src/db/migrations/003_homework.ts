import type { Migration } from '../migrate';

export const homework: Migration = {
  version: 3,
  name: 'homework',
  reason: 'Homework assignments per member with subject, due date, and done state. New table only; existing rows are not touched.',
  up(db) {
    db.exec(`
      CREATE TABLE homework (
        id TEXT PRIMARY KEY,
        member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
        subject TEXT NOT NULL CHECK (subject IN ('math','reading','writing','science','social-studies','language','art','music','other')),
        due_date TEXT NOT NULL CHECK (due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
        done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
        done_on TEXT CHECK (done_on IS NULL OR done_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_homework_member ON homework(member_id, done);
    `);
  },
};
