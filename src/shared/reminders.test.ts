import { describe, expect, it } from 'vitest'
import { planNotifications, type ReminderData } from './reminders'
import { DEFAULT_SETTINGS, type CalendarEvent, type FixedDate, type SessionNote } from './types'

const ev = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 1,
  title: 'ישיבת צוות',
  kind: 'meeting',
  kindLabel: '',
  studentId: null,
  date: '2026-11-29',
  allDay: false,
  startTime: '10:00',
  endTime: '10:45',
  location: 'חדר מורים',
  notes: '',
  recurrence: null,
  exdates: [],
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '',
  ...over
})

const studentEv = (over: Partial<CalendarEvent> = {}) =>
  ev({ id: 2, kind: 'student', studentId: 7, title: 'פגישה עם יוסי כ.', location: '', ...over })

function plan(now: Date, over: Partial<ReminderData> = {}, sent: string[] = []) {
  return planNotifications({
    now,
    settings: { ...DEFAULT_SETTINGS, morningSummary: false },
    todayEvents: [],
    studentMeetings: [],
    notes: [],
    fixedDates: [],
    tasks: [],
    studentNames: new Map([[7, 'יוסי כ.']]),
    wasSent: (k) => sent.includes(k),
    ...over
  })
}

// Sunday 29 Nov 2026
const at = (h: number, m: number) => new Date(2026, 10, 29, h, m)

describe('before-meeting reminders', () => {
  it('reminds within the configured window only', () => {
    expect(plan(at(9, 45), { todayEvents: [ev()] })).toEqual([])
    const n = plan(at(9, 52), { todayEvents: [ev()] })
    expect(n).toHaveLength(1)
    expect(n[0].title).toBe('בעוד 8 דקות: ישיבת צוות')
    expect(n[0].body).toBe('10:00–10:45 · חדר מורים')
    expect(n[0].command).toEqual({ kind: 'event', eventId: 1, date: '2026-11-29' })
    expect(plan(at(10, 0), { todayEvents: [ev()] })).toEqual([])
  })
  it('does not repeat and can be turned off', () => {
    expect(plan(at(9, 55), { todayEvents: [ev()] }, ['before:1:2026-11-29'])).toEqual([])
    expect(plan(at(9, 55), { todayEvents: [ev()], settings: { ...DEFAULT_SETTINGS, morningSummary: false, remindBeforeMinutes: 0 } })).toEqual([])
  })
})

describe('after a student meeting', () => {
  it('asks for a summary once the meeting ends', () => {
    const meeting = studentEv()
    expect(plan(at(10, 40), { studentMeetings: [meeting], todayEvents: [meeting] }).filter((n) => n.keys[0].startsWith('after'))).toEqual([])
    const n = plan(at(10, 46), { studentMeetings: [meeting], todayEvents: [meeting] })
    expect(n.map((x) => x.title)).toContain('הפגישה עם יוסי כ. הסתיימה')
    expect(n.find((x) => x.keys[0].startsWith('after'))?.command).toEqual({ kind: 'summarize', eventId: 2, date: '2026-11-29' })
  })
  it('stays quiet once a summary exists', () => {
    const note: SessionNote = {
      id: 1, studentId: 7, eventId: 2, date: '2026-11-29', startTime: '10:00', status: 'held',
      summary: '', nextStep: '', createdAt: '', updatedAt: ''
    }
    expect(plan(at(10, 50), { studentMeetings: [studentEv()], notes: [note] })).toEqual([])
  })
  it('sends one catch-up notification for meetings missed while the computer was off', () => {
    const yesterday = studentEv({ date: '2026-11-26' })
    const n = plan(at(18, 0), { studentMeetings: [yesterday] })
    expect(n).toHaveLength(1)
    expect(n[0].keys).toEqual(['pending:2026-11-29'])
    expect(n[0].title).toBe('פגישה אחת ממתינה לסיכום')
    expect(plan(at(18, 0), { studentMeetings: [yesterday] }, ['pending:2026-11-29'])).toEqual([])
  })
})

describe('morning summary', () => {
  it('summarises the day once, after the morning time', () => {
    const settings = { ...DEFAULT_SETTINGS }
    expect(plan(at(7, 0), { settings, todayEvents: [ev()] })).toEqual([])
    const n = plan(at(8, 0), { settings, todayEvents: [ev()] })
    expect(n).toHaveLength(1)
    expect(n[0].title).toBe('בוקר טוב! יום ראשון, י״ט כסלו')
    expect(n[0].body).toContain('פגישה אחת היום, הראשונה ב-10:00.')
    expect(plan(at(8, 1), { settings, todayEvents: [ev()] }, ['morning:2026-11-29'])).toEqual([])
  })
  it('covers pending summaries so no separate catch-up is sent', () => {
    const n = plan(at(8, 0), { settings: { ...DEFAULT_SETTINGS }, studentMeetings: [studentEv({ date: '2026-11-26' })] })
    expect(n).toHaveLength(1)
    expect(n[0].keys).toEqual(['morning:2026-11-29', 'pending:2026-11-29'])
    expect(n[0].body).toContain('סיכום אחד ממתין')
  })
})

describe('fixed date reminders', () => {
  const birthday: FixedDate = {
    id: 3, title: 'יום הולדת לדוגמה', kind: 'birthday', basis: 'hebrew', day: 22, month: 9, year: 5750,
    remindDaysBefore: 3, notes: '', createdAt: '', updatedAt: ''
  }
  it('reminds N days before and on the day', () => {
    // כ״ב כסלו תשפ״ז = 2 Dec 2026, three days after 29 Nov.
    const before = plan(at(9, 0), { fixedDates: [birthday] })
    expect(before).toHaveLength(1)
    expect(before[0].title).toBe('יום הולדת לדוגמה · בעוד 3 ימים')
    expect(before[0].body).toContain('גיל 37')
    const onDay = plan(new Date(2026, 11, 2, 9, 0), { fixedDates: [birthday] }, ['fixed:3:2026-12-02:before'])
    expect(onDay.map((n) => n.title)).toEqual(['היום: יום הולדת לדוגמה'])
  })
  it('catches up if the reminder day was missed, but waits for the morning', () => {
    const late = plan(new Date(2026, 10, 30, 9, 0), { fixedDates: [birthday] })
    expect(late[0].title).toBe('יום הולדת לדוגמה · מחרתיים')
    expect(plan(at(6, 0), { fixedDates: [birthday] })).toEqual([])
  })
})
