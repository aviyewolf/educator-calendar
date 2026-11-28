import { describe, expect, it } from 'vitest'
import { hasEnded, nextOccurrence, pendingSessions } from './sessions'
import { parseEventInput, parseSessionInput, ValidationError } from './validate'
import type { CalendarEvent, SessionNote } from './types'

const studentMeeting = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 5,
  title: 'פגישה עם יוסי',
  kind: 'student',
  kindLabel: '',
  studentId: 1,
  date: '2026-11-01',
  allDay: false,
  startTime: '10:00',
  endTime: '10:45',
  location: '',
  notes: '',
  recurrence: { freq: 'weekly', interval: 1, until: null },
  exdates: [],
  createdAt: '2026-10-25T08:00:00.000Z',
  updatedAt: '',
  ...over
})

const note = (date: string, over: Partial<SessionNote> = {}): SessionNote => ({
  id: 1,
  studentId: 1,
  eventId: 5,
  date,
  startTime: '10:00',
  status: 'held',
  summary: '',
  nextStep: '',
  createdAt: '',
  updatedAt: '',
  ...over
})

// Sunday 2026-11-22, 12:00 local time.
const NOW = new Date(2026, 10, 22, 12, 0)

describe('hasEnded', () => {
  it('compares against the end time today', () => {
    const ev = studentMeeting()
    expect(hasEnded(ev, '2026-11-22', NOW)).toBe(true)
    expect(hasEnded({ ...ev, endTime: '12:30' }, '2026-11-22', NOW)).toBe(false)
    expect(hasEnded(ev, '2026-11-21', NOW)).toBe(true)
    expect(hasEnded(ev, '2026-11-23', NOW)).toBe(false)
  })
  it('treats all-day meetings as ending with the day', () => {
    expect(hasEnded(studentMeeting({ allDay: true, startTime: null, endTime: null }), '2026-11-22', NOW)).toBe(false)
  })
})

describe('pendingSessions', () => {
  it('lists ended occurrences without a summary', () => {
    const pending = pendingSessions([studentMeeting()], [note('2026-11-08')], NOW)
    expect(pending.map((p) => p.date)).toEqual(['2026-11-01', '2026-11-15', '2026-11-22'])
  })
  it('ignores occurrences before the meeting was entered', () => {
    const ev = studentMeeting({ createdAt: '2026-11-10T08:00:00.000Z' })
    expect(pendingSessions([ev], [], NOW).map((p) => p.date)).toEqual(['2026-11-15', '2026-11-22'])
  })
  it('counts a "missed" record as handled', () => {
    const pending = pendingSessions([studentMeeting({ recurrence: null, date: '2026-11-15' })], [note('2026-11-15', { status: 'missed' })], NOW)
    expect(pending).toEqual([])
  })
  it('skips regular meetings and skipped occurrences', () => {
    const regular = studentMeeting({ id: 6, kind: 'meeting', studentId: null })
    const skipped = studentMeeting({ exdates: ['2026-11-15'] })
    expect(pendingSessions([regular], [], NOW)).toEqual([])
    expect(pendingSessions([skipped], [], NOW).map((p) => p.date)).not.toContain('2026-11-15')
  })
  it('respects the lookback window', () => {
    const old = studentMeeting({ date: '2026-01-04', createdAt: '2026-01-01T00:00:00.000Z' })
    const dates = pendingSessions([old], [], NOW, 14).map((p) => p.date)
    expect(dates).toEqual(['2026-11-08', '2026-11-15', '2026-11-22'])
  })
})

describe('nextOccurrence', () => {
  it('finds the next meeting that has not ended', () => {
    expect(nextOccurrence([studentMeeting()], NOW)?.date).toBe('2026-11-29')
    expect(nextOccurrence([studentMeeting({ endTime: '12:30' })], NOW)?.date).toBe('2026-11-22')
  })
})

describe('validation of student data', () => {
  it('requires a student for student meetings', () => {
    expect(() => parseEventInput({ ...studentMeeting(), studentId: null })).toThrow(ValidationError)
    expect(parseEventInput({ ...studentMeeting(), kind: 'meeting', studentId: 9 }).studentId).toBeNull()
  })
  it('validates session summaries', () => {
    expect(() => parseSessionInput({ ...note('2026-11-01'), status: 'maybe' })).toThrow(ValidationError)
    expect(parseSessionInput({ ...note('2026-11-01'), summary: '  טוב  ' }).summary).toBe('טוב')
  })
})
