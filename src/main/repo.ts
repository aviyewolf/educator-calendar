import type { DatabaseSync } from 'node:sqlite'
import { DEFAULT_SETTINGS, EVENT_KINDS, type EventKind } from '@shared/types'
import type {
  AppSettings,
  CalendarEvent,
  EventInput,
  FixedDate,
  FixedDateInput,
  ISODate,
  SessionNote,
  SessionNoteInput,
  Student,
  StudentInput,
  Task,
  TaskInput
} from '@shared/types'

type Row = Record<string, unknown>

const now = (): string => new Date().toISOString()
const nullableNumber = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))

function toEvent(r: Row): CalendarEvent {
  return {
    id: Number(r.id),
    title: String(r.title),
    kind: EVENT_KINDS.includes(r.kind as EventKind) ? (r.kind as EventKind) : 'meeting',
    kindLabel: String(r.kind_label ?? ''),
    studentId: nullableNumber(r.student_id),
    date: String(r.date),
    allDay: r.all_day === 1,
    startTime: (r.start_time as string | null) ?? null,
    endTime: (r.end_time as string | null) ?? null,
    location: String(r.location ?? ''),
    notes: String(r.notes ?? ''),
    recurrence: r.recurrence ? JSON.parse(String(r.recurrence)) : null,
    exdates: JSON.parse(String(r.exdates ?? '[]')),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  }
}

function toTask(r: Row): Task {
  return {
    id: Number(r.id),
    title: String(r.title),
    notes: String(r.notes ?? ''),
    dueDate: (r.due_date as string | null) ?? null,
    done: r.done === 1,
    doneAt: (r.done_at as string | null) ?? null,
    studentId: nullableNumber(r.student_id),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  }
}

function toFixedDate(r: Row): FixedDate {
  return {
    id: Number(r.id),
    title: String(r.title),
    kind: r.kind as FixedDate['kind'],
    basis: r.basis as FixedDate['basis'],
    day: Number(r.day),
    month: Number(r.month),
    year: nullableNumber(r.year),
    remindDaysBefore: Number(r.remind_days_before ?? 0),
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  }
}

function toStudent(r: Row): Student {
  return {
    id: Number(r.id),
    name: String(r.name),
    className: String(r.class_name ?? ''),
    notes: String(r.notes ?? ''),
    archived: r.archived === 1,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  }
}

function toSession(r: Row): SessionNote {
  return {
    id: Number(r.id),
    studentId: Number(r.student_id),
    eventId: nullableNumber(r.event_id),
    date: String(r.date),
    startTime: (r.start_time as string | null) ?? null,
    status: r.status === 'missed' ? 'missed' : 'held',
    summary: String(r.summary ?? ''),
    nextStep: String(r.next_step ?? ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  }
}

export class NotFoundError extends Error {}

/** All database access. Inputs are assumed to be validated already. */
export class Repository {
  constructor(private readonly db: DatabaseSync) {}

  private transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (err) {
      this.db.exec('ROLLBACK')
      throw err
    }
  }

  // ---------- events ----------

  listEventsInRange(from: ISODate, to: ISODate): CalendarEvent[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM events
         WHERE date <= ?
           AND (
             (recurrence IS NULL AND date >= ?)
             OR (recurrence IS NOT NULL
                 AND (json_extract(recurrence, '$.until') IS NULL
                      OR json_extract(recurrence, '$.until') >= ?))
           )
         ORDER BY date, start_time`
      )
      .all(to, from, from) as Row[]
    return rows.map(toEvent)
  }

  listEventsForStudent(studentId: number): CalendarEvent[] {
    const rows = this.db
      .prepare('SELECT * FROM events WHERE student_id = ? ORDER BY date, start_time')
      .all(studentId) as Row[]
    return rows.map(toEvent)
  }

  listStudentMeetingsSince(from: ISODate): CalendarEvent[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM events
         WHERE kind = 'student'
           AND (
             (recurrence IS NULL AND date >= ?)
             OR (recurrence IS NOT NULL
                 AND (json_extract(recurrence, '$.until') IS NULL
                      OR json_extract(recurrence, '$.until') >= ?))
           )
         ORDER BY date, start_time`
      )
      .all(from, from) as Row[]
    return rows.map(toEvent)
  }

  getEvent(id: number): CalendarEvent {
    const row = this.db.prepare('SELECT * FROM events WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new NotFoundError('הפגישה לא נמצאה')
    return toEvent(row)
  }

  private eventParams(e: EventInput): (string | number | null)[] {
    return [
      e.title,
      e.kind,
      e.kindLabel,
      e.studentId,
      e.date,
      e.allDay ? 1 : 0,
      e.startTime,
      e.endTime,
      e.location,
      e.notes,
      e.recurrence ? JSON.stringify(e.recurrence) : null,
      JSON.stringify(e.exdates)
    ]
  }

  private assertStudent(id: number | null): void {
    if (id !== null) this.getStudent(id)
  }

  createEvent(e: EventInput): CalendarEvent {
    this.assertStudent(e.studentId)
    const ts = now()
    const res = this.db
      .prepare(
        `INSERT INTO events (title, kind, kind_label, student_id, date, all_day, start_time, end_time, location, notes,
                             recurrence, exdates, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(...this.eventParams(e), ts, ts)
    return this.getEvent(Number(res.lastInsertRowid))
  }

  updateEvent(id: number, e: EventInput): CalendarEvent {
    this.assertStudent(e.studentId)
    const res = this.db
      .prepare(
        `UPDATE events SET title = ?, kind = ?, kind_label = ?, student_id = ?, date = ?, all_day = ?, start_time = ?,
                end_time = ?, location = ?, notes = ?, recurrence = ?, exdates = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(...this.eventParams(e), now(), id)
    if (res.changes === 0) throw new NotFoundError('הפגישה לא נמצאה')
    return this.getEvent(id)
  }

  skipOccurrence(id: number, date: ISODate): CalendarEvent {
    const ev = this.getEvent(id)
    if (!ev.exdates.includes(date)) ev.exdates.push(date)
    const { id: _id, createdAt: _c, updatedAt: _u, ...input } = ev
    return this.updateEvent(id, input)
  }

  removeEvent(id: number): void {
    // Summaries keep their history: event_id is set to NULL by the foreign key.
    this.db.prepare('DELETE FROM events WHERE id = ?').run(id)
  }

  // ---------- tasks ----------

  listTasks(): Task[] {
    const rows = this.db
      .prepare('SELECT * FROM tasks ORDER BY done, due_date IS NULL, due_date, created_at')
      .all() as Row[]
    return rows.map(toTask)
  }

  getTask(id: number): Task {
    const row = this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new NotFoundError('המשימה לא נמצאה')
    return toTask(row)
  }

  createTask(t: TaskInput): Task {
    this.assertStudent(t.studentId)
    const ts = now()
    const res = this.db
      .prepare(
        'INSERT INTO tasks (title, notes, due_date, student_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(t.title, t.notes, t.dueDate, t.studentId, ts, ts)
    return this.getTask(Number(res.lastInsertRowid))
  }

  updateTask(id: number, t: TaskInput): Task {
    this.assertStudent(t.studentId)
    const res = this.db
      .prepare('UPDATE tasks SET title = ?, notes = ?, due_date = ?, student_id = ?, updated_at = ? WHERE id = ?')
      .run(t.title, t.notes, t.dueDate, t.studentId, now(), id)
    if (res.changes === 0) throw new NotFoundError('המשימה לא נמצאה')
    return this.getTask(id)
  }

  setTaskDone(id: number, done: boolean): Task {
    const ts = now()
    const res = this.db
      .prepare('UPDATE tasks SET done = ?, done_at = ?, updated_at = ? WHERE id = ?')
      .run(done ? 1 : 0, done ? ts : null, ts, id)
    if (res.changes === 0) throw new NotFoundError('המשימה לא נמצאה')
    return this.getTask(id)
  }

  removeTask(id: number): void {
    this.db.prepare('DELETE FROM tasks WHERE id = ?').run(id)
  }

  // ---------- students ----------

  listStudents(): Student[] {
    const rows = this.db.prepare('SELECT * FROM students ORDER BY archived, name COLLATE NOCASE').all() as Row[]
    return rows.map(toStudent)
  }

  getStudent(id: number): Student {
    const row = this.db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new NotFoundError('התלמיד לא נמצא')
    return toStudent(row)
  }

  createStudent(s: StudentInput): Student {
    const ts = now()
    const res = this.db
      .prepare('INSERT INTO students (name, class_name, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(s.name, s.className, s.notes, ts, ts)
    return this.getStudent(Number(res.lastInsertRowid))
  }

  updateStudent(id: number, s: StudentInput): Student {
    const res = this.db
      .prepare('UPDATE students SET name = ?, class_name = ?, notes = ?, updated_at = ? WHERE id = ?')
      .run(s.name, s.className, s.notes, now(), id)
    if (res.changes === 0) throw new NotFoundError('התלמיד לא נמצא')
    return this.getStudent(id)
  }

  setStudentArchived(id: number, archived: boolean): Student {
    const res = this.db
      .prepare('UPDATE students SET archived = ?, updated_at = ? WHERE id = ?')
      .run(archived ? 1 : 0, now(), id)
    if (res.changes === 0) throw new NotFoundError('התלמיד לא נמצא')
    return this.getStudent(id)
  }

  /** Deletes the student, their meetings and (by cascade) their summaries. Linked tasks are kept. */
  removeStudent(id: number): void {
    this.transaction(() => {
      this.db.prepare('DELETE FROM session_notes WHERE student_id = ?').run(id)
      this.db.prepare('DELETE FROM events WHERE student_id = ?').run(id)
      this.db.prepare('DELETE FROM students WHERE id = ?').run(id)
    })
  }

  // ---------- session summaries ----------

  listSessionsInRange(from: ISODate, to: ISODate): SessionNote[] {
    const rows = this.db
      .prepare('SELECT * FROM session_notes WHERE date BETWEEN ? AND ? ORDER BY date, start_time')
      .all(from, to) as Row[]
    return rows.map(toSession)
  }

  listSessionsForStudent(studentId: number): SessionNote[] {
    const rows = this.db
      .prepare('SELECT * FROM session_notes WHERE student_id = ? ORDER BY date DESC, start_time DESC')
      .all(studentId) as Row[]
    return rows.map(toSession)
  }

  getSession(id: number): SessionNote {
    const row = this.db.prepare('SELECT * FROM session_notes WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new NotFoundError('הסיכום לא נמצא')
    return toSession(row)
  }

  private checkSessionLinks(n: SessionNoteInput): void {
    this.getStudent(n.studentId)
    if (n.eventId !== null) this.getEvent(n.eventId)
  }

  createSession(n: SessionNoteInput): SessionNote {
    this.checkSessionLinks(n)
    const ts = now()
    try {
      const res = this.db
        .prepare(
          `INSERT INTO session_notes (student_id, event_id, date, start_time, status, summary, next_step,
                                      created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(n.studentId, n.eventId, n.date, n.startTime, n.status, n.summary, n.nextStep, ts, ts)
      return this.getSession(Number(res.lastInsertRowid))
    } catch (err) {
      if (String(err).includes('UNIQUE')) throw new Error('כבר קיים סיכום לפגישה הזו')
      throw err
    }
  }

  updateSession(id: number, n: SessionNoteInput): SessionNote {
    this.checkSessionLinks(n)
    const res = this.db
      .prepare(
        `UPDATE session_notes SET student_id = ?, event_id = ?, date = ?, start_time = ?, status = ?,
                summary = ?, next_step = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(n.studentId, n.eventId, n.date, n.startTime, n.status, n.summary, n.nextStep, now(), id)
    if (res.changes === 0) throw new NotFoundError('הסיכום לא נמצא')
    return this.getSession(id)
  }

  removeSession(id: number): void {
    this.db.prepare('DELETE FROM session_notes WHERE id = ?').run(id)
  }

  // ---------- settings ----------

  getSettings(): AppSettings {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
    const stored: Record<string, unknown> = {}
    for (const r of rows) {
      try {
        stored[r.key] = JSON.parse(r.value)
      } catch {
        /* ignore a corrupt value; the default is used */
      }
    }
    const out = { ...DEFAULT_SETTINGS }
    for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[]) {
      if (typeof stored[key] === typeof DEFAULT_SETTINGS[key]) (out as Record<string, unknown>)[key] = stored[key]
    }
    return out
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const stmt = this.db.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
    this.transaction(() => {
      for (const [key, value] of Object.entries(patch)) stmt.run(key, JSON.stringify(value))
    })
    return this.getSettings()
  }

  // ---------- notification log ----------

  wasNotified(key: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM notification_log WHERE key = ?').get(key)
  }

  markNotified(keys: string[]): void {
    const stmt = this.db.prepare('INSERT OR IGNORE INTO notification_log (key, created_at) VALUES (?, ?)')
    const ts = now()
    this.transaction(() => {
      for (const key of keys) stmt.run(key, ts)
    })
  }

  /** Forget notification records older than the given number of days. */
  pruneNotificationLog(days: number): void {
    const cutoff = new Date(Date.now() - days * 86_400_000).toISOString()
    this.db.prepare('DELETE FROM notification_log WHERE created_at < ?').run(cutoff)
  }

  // ---------- fixed dates ----------

  listFixedDates(): FixedDate[] {
    const rows = this.db.prepare('SELECT * FROM fixed_dates ORDER BY title').all() as Row[]
    return rows.map(toFixedDate)
  }

  getFixedDate(id: number): FixedDate {
    const row = this.db.prepare('SELECT * FROM fixed_dates WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new NotFoundError('התאריך לא נמצא')
    return toFixedDate(row)
  }

  createFixedDate(f: FixedDateInput): FixedDate {
    const ts = now()
    const res = this.db
      .prepare(
        `INSERT INTO fixed_dates (title, kind, basis, day, month, year, remind_days_before, notes,
                                  created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(f.title, f.kind, f.basis, f.day, f.month, f.year, f.remindDaysBefore, f.notes, ts, ts)
    return this.getFixedDate(Number(res.lastInsertRowid))
  }

  updateFixedDate(id: number, f: FixedDateInput): FixedDate {
    const res = this.db
      .prepare(
        `UPDATE fixed_dates SET title = ?, kind = ?, basis = ?, day = ?, month = ?, year = ?,
                remind_days_before = ?, notes = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(f.title, f.kind, f.basis, f.day, f.month, f.year, f.remindDaysBefore, f.notes, now(), id)
    if (res.changes === 0) throw new NotFoundError('התאריך לא נמצא')
    return this.getFixedDate(id)
  }

  removeFixedDate(id: number): void {
    this.db.prepare('DELETE FROM fixed_dates WHERE id = ?').run(id)
  }
}
