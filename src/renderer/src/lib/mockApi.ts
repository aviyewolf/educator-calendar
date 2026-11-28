import type { Api } from '@shared/api'
import { addDays, todayISO, weekStart } from '@shared/dates'
import {
  parseEventInput,
  parseFixedDateInput,
  parseSessionInput,
  parseSettingsPatch,
  parseStudentInput,
  parseTaskInput
} from '@shared/validate'
import { DEFAULT_SETTINGS, type AppSettings, type CalendarEvent, type FixedDate, type SessionNote, type Student, type Task } from '@shared/types'

/** Browser-only stand-in for the database, used to preview the UI outside Electron. All names and dates here are made up. */
export function createMockApi(): Api {
  const KEY = 'educator-calendar-mock-v2'
  interface Store {
    events: CalendarEvent[]
    tasks: Task[]
    fixed: FixedDate[]
    students: Student[]
    sessions: SessionNote[]
    settings?: AppSettings
    nextId: number
  }

  const now = (): string => new Date().toISOString()

  const load = (): Store => {
    try {
      const raw = localStorage.getItem(KEY)
      if (raw) return JSON.parse(raw) as Store
    } catch {
      /* ignore */
    }
    return seed()
  }
  let store = load()
  const save = (): void => {
    try {
      localStorage.setItem(KEY, JSON.stringify(store))
    } catch {
      /* ignore */
    }
  }
  const id = (): number => store.nextId++
  const delay = <T>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(structuredClone(v)), 30))

  function seed(): Store {
    const t = todayISO()
    const sunday = weekStart(t)
    const ts = now()
    const created = new Date(Date.now() - 40 * 86_400_000).toISOString()
    const ev = (
      i: number,
      title: string,
      date: string,
      start: string | null,
      end: string | null,
      extra: Partial<CalendarEvent> = {}
    ): CalendarEvent => ({
      id: i, title, kind: 'meeting', kindLabel: '', studentId: null, date, allDay: !start, startTime: start, endTime: end,
      location: '', notes: '', recurrence: null, exdates: [], createdAt: ts, updatedAt: ts, ...extra
    })
    const st = (i: number, name: string, className: string, notes = ''): Student => ({
      id: i, name, className, notes, archived: false, createdAt: created, updatedAt: created
    })
    const weekly = { freq: 'weekly' as const, interval: 1, until: null }
    return {
      nextId: 100,
      students: [
        st(30, 'יוסי כ.', 'ז׳2', 'תלמיד בדוי לצורך הדגמה.'),
        st(31, 'נועה ל.', 'ח׳1'),
        st(32, 'דניאל מ.', 'ט׳3')
      ],
      events: [
        ev(1, 'ישיבת צוות', sunday, '08:30', '09:15', { location: 'חדר מורים', recurrence: weekly }),
        ev(2, 'שיחה עם הורים', t, '13:00', '13:30'),
        ev(3, 'השתלמות', addDays(t, 2), '16:00', '19:00', { location: 'מתנ״ס' }),
        ev(4, 'יום טיול שנתי', addDays(t, 6), null, null),
        ev(5, 'פגישה עם יוסי כ.', addDays(sunday, -21), '10:00', '10:45', {
          kind: 'student', studentId: 30, recurrence: weekly, location: 'חדר 12', createdAt: created
        }),
        ev(6, 'פגישה עם נועה ל.', addDays(sunday, -12), '11:00', '11:45', {
          kind: 'student', studentId: 31, recurrence: weekly, createdAt: created
        })
      ],
      sessions: [
        {
          id: 40, studentId: 30, eventId: 5, date: addDays(sunday, -21), startTime: '10:00', status: 'held',
          summary: 'פגישת היכרות (טקסט לדוגמה).',
          nextStep: 'לתאם פגישת המשך', createdAt: ts, updatedAt: ts
        },
        {
          id: 41, studentId: 30, eventId: 5, date: addDays(sunday, -14), startTime: '10:00', status: 'missed',
          summary: 'לא הגיע (דוגמה).', nextStep: '', createdAt: ts, updatedAt: ts
        }
      ],
      tasks: [
        { id: 10, title: 'להכין דו״ח חודשי', notes: '', dueDate: t, done: false, doneAt: null, studentId: null, createdAt: ts, updatedAt: ts },
        { id: 11, title: 'יוסי כ.: לתאם פגישת המשך', notes: '', dueDate: addDays(t, -1), done: false, doneAt: null, studentId: 30, createdAt: ts, updatedAt: ts },
        { id: 12, title: 'לקנות מתנה', notes: '', dueDate: null, done: false, doneAt: null, studentId: null, createdAt: ts, updatedAt: ts }
      ],
      fixed: [
        { id: 20, title: 'יום הולדת לדוגמה', kind: 'birthday', basis: 'hebrew', day: 22, month: 9, year: 5750, remindDaysBefore: 3, notes: '', createdAt: ts, updatedAt: ts },
        { id: 21, title: 'יום נישואין לדוגמה', kind: 'anniversary', basis: 'gregorian', day: 10, month: 12, year: 2000, remindDaysBefore: 7, notes: '', createdAt: ts, updatedAt: ts },
        { id: 22, title: 'אזכרה לדוגמה', kind: 'yahrzeit', basis: 'hebrew', day: 5, month: 10, year: 5775, remindDaysBefore: 7, notes: '', createdAt: ts, updatedAt: ts }
      ]
    }
  }

  const find = <T extends { id: number }>(list: T[], i: number): T => {
    const item = list.find((x) => x.id === i)
    if (!item) throw new Error('לא נמצא')
    return item
  }
  const mayOccurFrom = (e: CalendarEvent, from: string): boolean =>
    e.recurrence ? !e.recurrence.until || e.recurrence.until >= from : e.date >= from

  return {
    events: {
      async listInRange(from, to) {
        return delay(store.events.filter((e) => e.date <= to && mayOccurFrom(e, from)))
      },
      async listForStudent(studentId) {
        return delay(store.events.filter((e) => e.studentId === studentId))
      },
      async listStudentMeetingsSince(from) {
        return delay(store.events.filter((e) => e.kind === 'student' && mayOccurFrom(e, from)))
      },
      async create(input) {
        const e: CalendarEvent = { ...parseEventInput(input), id: id(), createdAt: now(), updatedAt: now() }
        store.events.push(e)
        save()
        return delay(e)
      },
      async update(i, input) {
        const e = find(store.events, i)
        Object.assign(e, parseEventInput(input), { updatedAt: now() })
        save()
        return delay(e)
      },
      async remove(i) {
        store.events = store.events.filter((e) => e.id !== i)
        for (const s of store.sessions) if (s.eventId === i) s.eventId = null
        save()
        return delay(undefined)
      },
      async skipOccurrence(i, date) {
        const e = find(store.events, i)
        if (!e.exdates.includes(date)) e.exdates.push(date)
        save()
        return delay(e)
      }
    },
    tasks: {
      async list() {
        return delay(store.tasks)
      },
      async create(input) {
        const t: Task = { ...parseTaskInput(input), id: id(), done: false, doneAt: null, createdAt: now(), updatedAt: now() }
        store.tasks.push(t)
        save()
        return delay(t)
      },
      async update(i, input) {
        const t = find(store.tasks, i)
        Object.assign(t, parseTaskInput(input), { updatedAt: now() })
        save()
        return delay(t)
      },
      async setDone(i, done) {
        const t = find(store.tasks, i)
        t.done = done
        t.doneAt = done ? now() : null
        save()
        return delay(t)
      },
      async remove(i) {
        store.tasks = store.tasks.filter((t) => t.id !== i)
        save()
        return delay(undefined)
      }
    },
    students: {
      async list() {
        return delay([...store.students].sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name, 'he')))
      },
      async create(input) {
        const s: Student = { ...parseStudentInput(input), id: id(), archived: false, createdAt: now(), updatedAt: now() }
        store.students.push(s)
        save()
        return delay(s)
      },
      async update(i, input) {
        const s = find(store.students, i)
        Object.assign(s, parseStudentInput(input), { updatedAt: now() })
        save()
        return delay(s)
      },
      async setArchived(i, archived) {
        const s = find(store.students, i)
        s.archived = archived
        save()
        return delay(s)
      },
      async remove(i) {
        store.students = store.students.filter((s) => s.id !== i)
        store.sessions = store.sessions.filter((s) => s.studentId !== i)
        store.events = store.events.filter((e) => e.studentId !== i)
        for (const t of store.tasks) if (t.studentId === i) t.studentId = null
        save()
        return delay(undefined)
      }
    },
    sessions: {
      async listInRange(from, to) {
        return delay(store.sessions.filter((s) => s.date >= from && s.date <= to))
      },
      async listForStudent(studentId) {
        return delay(
          store.sessions
            .filter((s) => s.studentId === studentId)
            .sort((a, b) => b.date.localeCompare(a.date) || (b.startTime ?? '').localeCompare(a.startTime ?? ''))
        )
      },
      async create(input) {
        const n = parseSessionInput(input)
        if (n.eventId !== null && store.sessions.some((s) => s.eventId === n.eventId && s.date === n.date)) {
          throw new Error('כבר קיים סיכום לפגישה הזו')
        }
        const s: SessionNote = { ...n, id: id(), createdAt: now(), updatedAt: now() }
        store.sessions.push(s)
        save()
        return delay(s)
      },
      async update(i, input) {
        const s = find(store.sessions, i)
        Object.assign(s, parseSessionInput(input), { updatedAt: now() })
        save()
        return delay(s)
      },
      async remove(i) {
        store.sessions = store.sessions.filter((s) => s.id !== i)
        save()
        return delay(undefined)
      }
    },
    settings: {
      async get() {
        return delay({ ...DEFAULT_SETTINGS, ...store.settings, canOpenAtLogin: false })
      },
      async update(patch) {
        store.settings = { ...DEFAULT_SETTINGS, ...store.settings, ...parseSettingsPatch(patch) }
        save()
        return delay({ ...store.settings, canOpenAtLogin: false })
      },
      async testNotification() {
        alert('כך תיראה תזכורת (בדפדפן זו רק הדמיה)')
      }
    },
    backup: {
      async status() {
        return { enabled: true, dir: String.raw`G:\My Drive\לוח לאיש חינוך - גיבויים`, location: 'drive' as const, lastBackupAt: new Date().toISOString(), copies: 12, error: null }
      },
      async runNow() {
        return { enabled: true, dir: String.raw`G:\My Drive\לוח לאיש חינוך - גיבויים`, location: 'drive' as const, lastBackupAt: new Date().toISOString(), copies: 13, error: null }
      },
      async chooseFolder() {
        return { enabled: true, dir: String.raw`D:\גיבויים`, location: 'custom' as const, lastBackupAt: null, copies: 0, error: null }
      },
      async openFolder() {}
    },
    updates: {
      async status() {
        return { currentVersion: '1.0.0', state: 'dev' as const, newVersion: null, checkedAt: null }
      },
      async installNow() {}
    },
    app: {
      async takeCommand() {
        return null
      },
      onCommand() {
        return () => {}
      }
    },
    fixedDates: {
      async list() {
        return delay(store.fixed)
      },
      async create(input) {
        const f: FixedDate = { ...parseFixedDateInput(input), id: id(), createdAt: now(), updatedAt: now() }
        store.fixed.push(f)
        save()
        return delay(f)
      },
      async update(i, input) {
        const f = find(store.fixed, i)
        Object.assign(f, parseFixedDateInput(input), { updatedAt: now() })
        save()
        return delay(f)
      },
      async remove(i) {
        store.fixed = store.fixed.filter((f) => f.id !== i)
        save()
        return delay(undefined)
      }
    }
  }
}
