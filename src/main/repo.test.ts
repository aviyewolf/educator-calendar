import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from './db'
import { Repository } from './repo'
import type { EventInput, SessionNoteInput } from '@shared/types'

const meeting = (over: Partial<EventInput> = {}): EventInput => ({
  title: 'פגישה',
  kind: 'meeting',
  kindLabel: '',
  studentId: null,
  date: '2026-11-29',
  allDay: false,
  startTime: '10:00',
  endTime: '10:45',
  location: '',
  notes: '',
  recurrence: null,
  exdates: [],
  ...over
})

function setup() {
  const repo = new Repository(openDatabase(':memory:'))
  const student = repo.createStudent({ name: 'יוסי כ.', className: 'ז׳2', notes: '' })
  const ev = repo.createEvent(meeting({ kind: 'student', studentId: student.id, title: 'פגישה עם יוסי' }))
  const session = (over: Partial<SessionNoteInput> = {}): SessionNoteInput => ({
    studentId: student.id,
    eventId: ev.id,
    date: ev.date,
    startTime: '10:00',
    status: 'held',
    summary: 'סיכום',
    nextStep: '',
    ...over
  })
  return { repo, student, ev, session }
}

describe('repository', () => {
  it('stores student meetings and summaries', () => {
    const { repo, student, ev, session } = setup()
    expect(repo.listEventsForStudent(student.id).map((e) => e.id)).toEqual([ev.id])
    repo.createSession(session())
    expect(repo.listSessionsForStudent(student.id)).toHaveLength(1)
  })

  it('allows only one summary per occurrence', () => {
    const { repo, session } = setup()
    repo.createSession(session())
    expect(() => repo.createSession(session())).toThrow('כבר קיים סיכום')
    // A session outside the calendar has no such limit.
    repo.createSession(session({ eventId: null }))
    repo.createSession(session({ eventId: null }))
  })

  it('keeps summaries when the meeting is deleted', () => {
    const { repo, student, ev, session } = setup()
    repo.createSession(session())
    repo.removeEvent(ev.id)
    const notes = repo.listSessionsForStudent(student.id)
    expect(notes).toHaveLength(1)
    expect(notes[0].eventId).toBeNull()
  })

  it('deleting a student removes their meetings and summaries but keeps tasks', () => {
    const { repo, student, session } = setup()
    repo.createSession(session())
    const task = repo.createTask({ title: 'מעקב', notes: '', dueDate: null, studentId: student.id })
    repo.removeStudent(student.id)
    expect(repo.listStudents()).toEqual([])
    expect(repo.listEventsInRange('2026-01-01', '2026-12-31')).toEqual([])
    expect(repo.listSessionsInRange('2026-01-01', '2026-12-31')).toEqual([])
    expect(repo.getTask(task.id).studentId).toBeNull()
  })

  it('rejects links to students that do not exist', () => {
    const { repo } = setup()
    expect(() => repo.createEvent(meeting({ kind: 'student', studentId: 999 }))).toThrow('התלמיד לא נמצא')
  })

  it('finds student meetings that may still have occurrences', () => {
    const { repo, ev } = setup()
    repo.createEvent(meeting({ date: '2026-12-01' }))
    expect(repo.listStudentMeetingsSince('2026-11-01').map((e) => e.id)).toEqual([ev.id])
    expect(repo.listStudentMeetingsSince('2026-12-01')).toEqual([])
  })
})

describe('migrations', () => {
  it('upgrades a version 1 database and keeps a backup copy first', () => {
    const dir = mkdtempSync(join(tmpdir(), 'calendar-db-'))
    const file = join(dir, 'test.db')
    // Build a v1 database by hand.
    const v1 = new DatabaseSync(file)
    v1.exec(`
      CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'meeting',
        date TEXT NOT NULL, all_day INTEGER NOT NULL DEFAULT 0, start_time TEXT, end_time TEXT,
        location TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', recurrence TEXT,
        exdates TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
        due_date TEXT, done INTEGER NOT NULL DEFAULT 0, done_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE fixed_dates (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, kind TEXT NOT NULL,
        basis TEXT NOT NULL, day INTEGER NOT NULL, month INTEGER NOT NULL, year INTEGER,
        remind_days_before INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      INSERT INTO events (title, date, start_time, created_at, updated_at) VALUES ('ישנה', '2026-11-01', '09:00', 'x', 'x');
      PRAGMA user_version = 1;
    `)
    v1.close()

    const repo = new Repository(openDatabase(file))
    const events = repo.listEventsInRange('2026-11-01', '2026-11-30')
    expect(events[0].title).toBe('ישנה')
    expect(events[0].studentId).toBeNull()
    expect(readdirSync(dir).some((f) => f.startsWith('test.db.bak-v1-'))).toBe(true)
  })
})
