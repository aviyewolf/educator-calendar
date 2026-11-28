import { describe, expect, it } from 'vitest'
import { addDays, diffDays, isValidISO, weekStart } from './dates'
import {
  formatHebrew,
  hebrewMonthRange,
  holidaysInRange,
  isRestDay,
  nextHebrewMonth,
  parseHebrewYear,
  prevHebrewMonth
} from './hebrew'
import { expandEvents, occurrenceDates } from './recurrence'
import { describeFixedDate, fixedDatesInRange, nextOccurrence } from './fixedDates'
import { parseEventInput, parseFixedDateInput, ValidationError } from './validate'
import type { CalendarEvent, FixedDate } from './types'

const event = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 1,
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
  createdAt: '',
  updatedAt: '',
  ...over
})

const fixed = (over: Partial<FixedDate> = {}): FixedDate => ({
  id: 1,
  title: 'יום הולדת',
  kind: 'birthday',
  basis: 'hebrew',
  day: 15,
  month: 11,
  year: null,
  remindDaysBefore: 0,
  notes: '',
  createdAt: '',
  updatedAt: '',
  ...over
})

describe('dates', () => {
  it('adds days across DST and month ends', () => {
    expect(addDays('2026-03-26', 3)).toBe('2026-03-29')
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(diffDays('2026-03-20', '2026-04-03')).toBe(14)
  })
  it('starts weeks on Sunday', () => {
    expect(weekStart('2026-11-28')).toBe('2026-11-22') // Saturday → previous Sunday
    expect(weekStart('2026-11-29')).toBe('2026-11-29')
  })
  it('validates ISO dates', () => {
    expect(isValidISO('2026-02-29')).toBe(false)
    expect(isValidISO('2028-02-29')).toBe(true)
    expect(isValidISO('2026-1-5')).toBe(false)
  })
})

describe('hebrew calendar', () => {
  it('formats Hebrew dates', () => {
    expect(formatHebrew('2026-11-28')).toBe('י״ח כסלו תשפ״ז')
  })
  it('finds the Hebrew month range and navigates between months', () => {
    const r = hebrewMonthRange('2026-11-28')
    expect(r.label).toBe('כסלו תשפ״ז')
    expect(formatHebrew(r.start)).toBe('א׳ כסלו תשפ״ז')
    expect(formatHebrew(nextHebrewMonth('2026-11-28'), false)).toBe('א׳ טבת')
    expect(formatHebrew(prevHebrewMonth('2026-11-28'), false)).toBe('א׳ מרחשון')
  })
  it('walks through Adar I and Adar II in a leap year', () => {
    // 5787 is a leap year.
    let d = hebrewMonthRange('2027-02-08').start // Adar I 5787
    expect(hebrewMonthRange(d).label).toBe('אדר א׳ תשפ״ז')
    d = nextHebrewMonth(d)
    expect(hebrewMonthRange(d).label).toBe('אדר ב׳ תשפ״ז')
    d = nextHebrewMonth(d)
    expect(hebrewMonthRange(d).label).toBe('ניסן תשפ״ז')
  })
  it('lists Israeli holidays without nikud', () => {
    const h = holidaysInRange('2026-12-01', '2026-12-31')
    const dec5 = h.get('2026-12-05')?.map((x) => x.title) ?? []
    expect(dec5).toContain('פרשת וישב')
    expect(dec5.some((t) => t.startsWith('חנוכה'))).toBe(true)
    expect(h.get('2026-12-10')?.some((x) => x.category === 'roshChodesh')).toBe(true)
  })
  it('marks Yom Tov as a rest day (Israel: one day of Shavuot)', () => {
    const h = holidaysInRange('2027-06-01', '2027-06-30')
    const shavuot = [...h.entries()].find(([, l]) => l.some((x) => x.title.includes('שבועות') && x.category === 'yomtov'))
    expect(shavuot).toBeDefined()
    expect(isRestDay(shavuot![0], shavuot![1])).toBe(true)
  })
  it('parses Hebrew years', () => {
    expect(parseHebrewYear('תש״מ')).toBe(5740)
    expect(parseHebrewYear('תש"מ')).toBe(5740)
    expect(parseHebrewYear('5740')).toBe(5740)
    expect(parseHebrewYear('740')).toBe(5740)
    expect(parseHebrewYear('')).toBeNull()
  })
})

describe('recurrence', () => {
  it('returns a one-off event only inside the range', () => {
    expect(occurrenceDates(event(), '2026-11-01', '2026-11-30')).toEqual(['2026-11-29'])
    expect(occurrenceDates(event(), '2026-12-01', '2026-12-31')).toEqual([])
  })
  it('expands weekly series, honoring until and skipped dates', () => {
    const ev = event({
      recurrence: { freq: 'weekly', interval: 1, until: '2026-12-20' },
      exdates: ['2026-12-13']
    })
    expect(occurrenceDates(ev, '2026-12-01', '2026-12-31')).toEqual(['2026-12-06', '2026-12-20'])
  })
  it('expands biweekly series starting mid-range', () => {
    const ev = event({ recurrence: { freq: 'weekly', interval: 2, until: null } })
    expect(occurrenceDates(ev, '2026-12-01', '2027-01-10')).toEqual(['2026-12-13', '2026-12-27', '2027-01-10'])
  })
  it('expands monthly series and skips months without the day', () => {
    const ev = event({ date: '2026-10-31', recurrence: { freq: 'monthly', interval: 1, until: null } })
    expect(occurrenceDates(ev, '2026-10-01', '2027-01-31')).toEqual(['2026-10-31', '2026-12-31', '2027-01-31'])
  })
  it('sorts all-day items before timed ones', () => {
    const a = event({ id: 1, startTime: '09:00' })
    const b = event({ id: 2, allDay: true, startTime: null, endTime: null })
    expect(expandEvents([a, b], '2026-11-29', '2026-11-29').map((o) => o.event.id)).toEqual([2, 1])
  })
})

describe('fixed dates', () => {
  it('finds a Hebrew birthday with unknown year (ט״ו בשבט)', () => {
    const occ = fixedDatesInRange([fixed()], '2027-01-01', '2027-02-28')
    expect(occ.map((o) => o.date)).toEqual(['2027-01-23'])
    expect(formatHebrew(occ[0].date, false)).toBe('ט״ו שבט')
    expect(occ[0].years).toBeNull()
  })
  it('computes age for a known Hebrew year', () => {
    const fd = fixed({ day: 10, month: 7, year: 5740 }) // י׳ תשרי תש״מ
    const occ = nextOccurrence(fd, '2026-11-28')!
    expect(formatHebrew(occ.date)).toBe('י׳ תשרי תשפ״ח')
    expect(occ.years).toBe(48)
  })
  it('moves Adar birthdays to Adar II in a leap year', () => {
    const fd = fixed({ day: 14, month: 12, year: 5785 }) // י״ד אדר תשפ״ה (regular year)
    const occ = fixedDatesInRange([fd], '2027-01-01', '2027-04-30')
    expect(formatHebrew(occ[0].date, false)).toBe('י״ד אדר ב׳')
  })
  it('handles Gregorian dates and Feb 29', () => {
    const fd = fixed({ basis: 'gregorian', day: 29, month: 2, year: 2000 })
    const occ = fixedDatesInRange([fd], '2027-01-01', '2027-12-31')
    expect(occ[0].date).toBe('2027-02-28')
    expect(occ[0].years).toBe(27)
  })
  it('does not show dates before the original year', () => {
    const fd = fixed({ basis: 'gregorian', day: 1, month: 6, year: 2030 })
    expect(fixedDatesInRange([fd], '2027-01-01', '2027-12-31')).toEqual([])
  })
  it('describes fixed dates', () => {
    expect(describeFixedDate(fixed())).toBe('ט״ו בשבט')
    expect(describeFixedDate(fixed({ basis: 'gregorian', day: 3, month: 5, year: 1980 }))).toBe('3 במאי 1980')
  })
})

describe('validation', () => {
  it('accepts a valid event and trims text', () => {
    const e = parseEventInput({ ...event(), title: '  שיחה  ' })
    expect(e.title).toBe('שיחה')
  })
  it('rejects bad events', () => {
    expect(() => parseEventInput({ ...event(), title: '' })).toThrow(ValidationError)
    expect(() => parseEventInput({ ...event(), startTime: '25:00' })).toThrow(ValidationError)
    expect(() => parseEventInput({ ...event(), startTime: '11:00', endTime: '10:00' })).toThrow(ValidationError)
    expect(() => parseEventInput('x')).toThrow(ValidationError)
  })
  it('rejects Adar II in a regular year', () => {
    expect(() => parseFixedDateInput({ ...fixed(), month: 13, day: 1, year: 5785 })).toThrow(ValidationError)
    expect(parseFixedDateInput({ ...fixed(), month: 13, day: 1, year: 5784 }).month).toBe(13)
  })
})

describe('Marcheshvan', () => {
  it('is written in full, also in Rosh Chodesh titles', () => {
    expect(formatHebrew('2026-11-01', false)).toBe('כ״א מרחשון')
    const titles = [...holidaysInRange('2026-10-01', '2026-10-31').values()].flat().map((h) => h.title)
    expect(titles).toContain('ראש חודש מרחשון')
    expect(titles.join(' ')).not.toMatch(/(^|[^ר])חשו?ון/)
  })
})

describe('custom repeats and appointment types', () => {
  it('repeats daily every N days', () => {
    const ev = event({ date: '2026-11-29', recurrence: { freq: 'daily', interval: 3, until: '2026-12-10' } })
    expect(occurrenceDates(ev, '2026-11-01', '2026-12-31')).toEqual(['2026-11-29', '2026-12-02', '2026-12-05', '2026-12-08'])
  })
  it('repeats weekly on chosen weekdays (Sun 29 Nov; Mon + Wed)', () => {
    const ev = event({ date: '2026-11-29', recurrence: { freq: 'weekly', interval: 1, byWeekday: [1, 3], until: null } })
    expect(occurrenceDates(ev, '2026-11-29', '2026-12-12')).toEqual(['2026-11-30', '2026-12-02', '2026-12-07', '2026-12-09'])
  })
  it('repeats every two weeks on chosen weekdays, starting mid-range', () => {
    const ev = event({ date: '2026-11-29', recurrence: { freq: 'weekly', interval: 2, byWeekday: [0, 4], until: null } })
    expect(occurrenceDates(ev, '2026-12-05', '2026-12-31')).toEqual(['2026-12-13', '2026-12-17', '2026-12-27', '2026-12-31'])
  })
  it('repeats yearly', () => {
    const ev = event({ date: '2026-03-15', recurrence: { freq: 'yearly', interval: 1, until: null } })
    expect(occurrenceDates(ev, '2026-01-01', '2028-12-31')).toEqual(['2026-03-15', '2027-03-15', '2028-03-15'])
  })
  it('accepts the new types and requires a name for custom ones', () => {
    expect(parseEventInput({ ...event(), kind: 'lesson' }).kind).toBe('lesson')
    expect(() => parseEventInput({ ...event(), kind: 'custom', kindLabel: '' })).toThrow(ValidationError)
    expect(parseEventInput({ ...event(), kind: 'custom', kindLabel: 'השתלמות' }).kindLabel).toBe('השתלמות')
    expect(parseEventInput({ ...event(), kind: 'meeting', kindLabel: 'x' }).kindLabel).toBe('')
    expect(() => parseEventInput({ ...event(), kind: 'party' })).toThrow(ValidationError)
    expect(parseEventInput({ ...event(), recurrence: { freq: 'weekly', interval: 1, byWeekday: [3, 1, 3], until: null } }).recurrence?.byWeekday).toEqual([1, 3])
  })
})
