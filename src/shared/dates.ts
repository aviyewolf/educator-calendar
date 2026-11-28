import type { ISODate } from './types'

const pad = (n: number): string => String(n).padStart(2, '0')

export function toISO(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Parse YYYY-MM-DD as a local date (never UTC). */
export function fromISO(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function todayISO(): ISODate {
  return toISO(new Date())
}

export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISO(s)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** Whole days from a to b (b - a). Rounded so DST shifts don't matter. */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000)
}

export function weekday(s: ISODate): number {
  return fromISO(s).getDay()
}

/** Sunday of the week containing s (Israeli weeks start on Sunday). */
export function weekStart(s: ISODate): ISODate {
  return addDays(s, -weekday(s))
}

export function daysInGregorianMonth(year: number, month1: number): number {
  return new Date(year, month1, 0).getDate()
}

export function isValidISO(s: unknown): s is ISODate {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  return toISO(fromISO(s)) === s
}

export function isValidTime(s: unknown): s is string {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)
}

export const WEEKDAYS_HE = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
export const WEEKDAYS_SHORT_HE = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
export const GREG_MONTHS_HE = [
  'ינואר',
  'פברואר',
  'מרץ',
  'אפריל',
  'מאי',
  'יוני',
  'יולי',
  'אוגוסט',
  'ספטמבר',
  'אוקטובר',
  'נובמבר',
  'דצמבר'
]

/** "28 בנובמבר 2026" */
export function formatGregorian(s: ISODate, withYear = true): string {
  const d = fromISO(s)
  const base = `${d.getDate()} ב${GREG_MONTHS_HE[d.getMonth()]}`
  return withYear ? `${base} ${d.getFullYear()}` : base
}

/** "28.11.2026" */
export function formatGregorianShort(s: ISODate): string {
  const d = fromISO(s)
  return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`
}

/** Sort key for an item with an optional start time; all-day items come first. */
export function timeSortKey(allDay: boolean, startTime: string | null): string {
  return allDay || !startTime ? '' : startTime
}
