import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'

/**
 * Each entry upgrades the schema by one version. Never edit an existing entry
 * once it has shipped — append a new one instead.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE events (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT    NOT NULL,
    kind        TEXT    NOT NULL DEFAULT 'meeting',
    date        TEXT    NOT NULL,
    all_day     INTEGER NOT NULL DEFAULT 0,
    start_time  TEXT,
    end_time    TEXT,
    location    TEXT    NOT NULL DEFAULT '',
    notes       TEXT    NOT NULL DEFAULT '',
    recurrence  TEXT,
    exdates     TEXT    NOT NULL DEFAULT '[]',
    created_at  TEXT    NOT NULL,
    updated_at  TEXT    NOT NULL
  );
  CREATE INDEX events_date ON events(date);

  CREATE TABLE tasks (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT    NOT NULL,
    notes       TEXT    NOT NULL DEFAULT '',
    due_date    TEXT,
    done        INTEGER NOT NULL DEFAULT 0,
    done_at     TEXT,
    created_at  TEXT    NOT NULL,
    updated_at  TEXT    NOT NULL
  );

  CREATE TABLE fixed_dates (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    title               TEXT    NOT NULL,
    kind                TEXT    NOT NULL,
    basis               TEXT    NOT NULL,
    day                 INTEGER NOT NULL,
    month               INTEGER NOT NULL,
    year                INTEGER,
    remind_days_before  INTEGER NOT NULL DEFAULT 0,
    notes               TEXT    NOT NULL DEFAULT '',
    created_at          TEXT    NOT NULL,
    updated_at          TEXT    NOT NULL
  );
  `,
  // v2: students, student meetings and session summaries.
  `
  CREATE TABLE students (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    class_name  TEXT    NOT NULL DEFAULT '',
    notes       TEXT    NOT NULL DEFAULT '',
    archived    INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT    NOT NULL,
    updated_at  TEXT    NOT NULL
  );

  ALTER TABLE events ADD COLUMN student_id INTEGER REFERENCES students(id) ON DELETE SET NULL;
  CREATE INDEX events_student ON events(student_id);

  ALTER TABLE tasks ADD COLUMN student_id INTEGER REFERENCES students(id) ON DELETE SET NULL;

  -- Summaries outlive their calendar meeting: deleting a meeting keeps the history.
  CREATE TABLE session_notes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    event_id    INTEGER REFERENCES events(id) ON DELETE SET NULL,
    date        TEXT    NOT NULL,
    start_time  TEXT,
    status      TEXT    NOT NULL DEFAULT 'held',
    summary     TEXT    NOT NULL DEFAULT '',
    next_step   TEXT    NOT NULL DEFAULT '',
    created_at  TEXT    NOT NULL,
    updated_at  TEXT    NOT NULL
  );
  CREATE UNIQUE INDEX session_notes_occurrence ON session_notes(event_id, date) WHERE event_id IS NOT NULL;
  CREATE INDEX session_notes_student ON session_notes(student_id, date);
  CREATE INDEX session_notes_date ON session_notes(date);
  `,
  // v3: settings and a record of notifications already shown (so they never repeat).
  `
  CREATE TABLE settings (
    key    TEXT PRIMARY KEY,
    value  TEXT NOT NULL
  );
  CREATE TABLE notification_log (
    key         TEXT PRIMARY KEY,
    created_at  TEXT NOT NULL
  );
  `,
  // v4: appointment types (lesson, committee, event, custom) with a user-defined label.
  `
  ALTER TABLE events ADD COLUMN kind_label TEXT NOT NULL DEFAULT '';
  `
]

/** Quotes a file path for use in SQL (e.g. VACUUM INTO). */
export function quote(path: string): string {
  return `'${path.replace(/'/g, "''")}'`
}

export function openDatabase(file: string): DatabaseSync {
  const isNew = !existsSync(file)
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;')

  const row = db.prepare('PRAGMA user_version').get() as { user_version: number }
  const current = row.user_version
  if (current > MIGRATIONS.length) {
    throw new Error(`מסד הנתונים נוצר בגרסה חדשה יותר של התוכנה (${current}).`)
  }
  if (current < MIGRATIONS.length) {
    // Keep a copy of the data before changing its structure.
    if (!isNew && current > 0) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      db.exec(`VACUUM INTO ${quote(`${file}.bak-v${current}-${stamp}`)}`)
    }
    for (let v = current; v < MIGRATIONS.length; v++) {
      db.exec('BEGIN')
      try {
        db.exec(MIGRATIONS[v])
        db.exec(`PRAGMA user_version = ${v + 1}`)
        db.exec('COMMIT')
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    }
  }
  return db
}
