import { describe, expect, it } from 'vitest'
import { findConflicts, overlaps } from './conflicts'
import type { CalendarEvent } from './types'

const ev = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 1,
  title: 'ישיבת צוות',
  kind: 'meeting',
  kindLabel: '',
  studentId: null,
  date: '2026-12-06',
  allDay: false,
  startTime: '10:00',
  endTime: '11:00',
  location: '',
  notes: '',
  recurrence: null,
  exdates: [],
  createdAt: '',
  updatedAt: '',
  ...over
})

const TODAY = '2026-12-03'

describe('overlaps', () => {
  it('detects overlapping and touching times', () => {
    expect(overlaps(ev(), ev({ startTime: '10:30', endTime: '11:30' }))).toBe(true)
    expect(overlaps(ev(), ev({ startTime: '11:00', endTime: '12:00' }))).toBe(false) // back to back is fine
    expect(overlaps(ev(), ev({ startTime: '09:00', endTime: '10:00' }))).toBe(false)
    expect(overlaps(ev(), ev({ startTime: '09:00', endTime: '12:00' }))).toBe(true)
  })
  it('assumes 30 minutes when there is no end time', () => {
    expect(overlaps(ev({ endTime: null }), ev({ startTime: '10:20', endTime: '10:40' }))).toBe(true)
    expect(overlaps(ev({ endTime: null }), ev({ startTime: '10:30', endTime: '10:40' }))).toBe(false)
  })
  it('treats all-day items as clashing with the whole day', () => {
    expect(overlaps(ev({ allDay: true, startTime: null, endTime: null }), ev())).toBe(true)
  })
})

describe('findConflicts', () => {
  const existing = ev({ id: 7 })

  it('finds a clash on the same date only', () => {
    expect(findConflicts(ev({ id: 0, startTime: '10:30', endTime: '11:15' }), [existing], TODAY).map((c) => c.other.id)).toEqual([7])
    expect(findConflicts(ev({ id: 0, date: '2026-12-07' }), [existing], TODAY)).toEqual([])
  })
  it('ignores the appointment being edited', () => {
    expect(findConflicts(ev({ id: 7, startTime: '10:15' }), [existing], TODAY)).toEqual([])
  })
  it('checks upcoming occurrences of a recurring draft against recurring items', () => {
    const weeklyStaff = ev({ id: 7, date: '2026-11-01', recurrence: { freq: 'weekly', interval: 1, until: null } }) // Sundays
    const draft = ev({ id: 0, date: '2026-12-13', startTime: '10:45', endTime: '11:30', recurrence: { freq: 'weekly', interval: 2, until: '2027-01-10' } })
    expect(findConflicts(draft, [weeklyStaff], TODAY).map((c) => c.date)).toEqual(['2026-12-13', '2026-12-27', '2027-01-10'])
  })
  it('does not look into the past for a series that started earlier', () => {
    const draft = ev({ id: 0, date: '2026-11-01', recurrence: { freq: 'weekly', interval: 1, until: '2026-11-30' } })
    expect(findConflicts(draft, [ev({ id: 7, date: '2026-11-08' })], TODAY)).toEqual([])
  })
})
