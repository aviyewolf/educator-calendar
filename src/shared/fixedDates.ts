import { HDate, HebrewCalendar } from '@hebcal/core'
import { addDays, daysInGregorianMonth, fromISO, toISO } from './dates'
import { fromHDate, hebrewMonthName, hebrewNumber, toHDate } from './hebrew'
import type { FixedDate, FixedDateKind, ISODate } from './types'

export interface FixedOccurrence {
  fixed: FixedDate
  date: ISODate
  /** Years since the original date (age, years married…), or null when the year is unknown. */
  years: number | null
  key: string
}

export const FIXED_KIND_LABELS: Record<FixedDateKind, string> = {
  birthday: 'יום הולדת',
  anniversary: 'יום נישואין',
  yahrzeit: 'אזכרה',
  other: 'אחר'
}

/**
 * When the original Hebrew year is unknown we still need a concrete date for
 * hebcal's anniversary rules. Pick an early year in which the date exists.
 * Adar I / Adar II (12, 13) only exist together in a leap year.
 */
function referenceYear(day: number, month: number): number {
  for (let y = 5600; y < 5700; y++) {
    if (month >= 12 && !HDate.isLeapYear(y)) continue
    if (HDate.daysInMonth(month, y) >= day) return y
  }
  return 5600
}

export function isValidHebrewDate(day: number, month: number, year: number | null): boolean {
  if (!Number.isInteger(day) || !Number.isInteger(month) || month < 1 || month > 13 || day < 1 || day > 30) {
    return false
  }
  if (year === null) return true
  if (month === 13 && !HDate.isLeapYear(year)) return false
  return HDate.daysInMonth(month, year) >= day
}

function originHDate(fd: FixedDate): HDate {
  const year = fd.year ?? referenceYear(fd.day, fd.month)
  return new HDate(fd.day, fd.month, year)
}

/** Date of the fixed date in a given Hebrew year, following hebcal's birthday / yahrzeit rules. */
function hebrewOccurrence(fd: FixedDate, hyear: number): ISODate | null {
  const origin = originHDate(fd)
  const hd =
    fd.kind === 'yahrzeit'
      ? HebrewCalendar.getYahrzeit(hyear, origin)
      : HebrewCalendar.getBirthdayOrAnniversary(hyear, origin)
  return hd ? fromHDate(hd) : null
}

function gregorianOccurrence(fd: FixedDate, gyear: number): ISODate {
  // Feb 29 falls back to Feb 28 in non-leap years.
  const day = Math.min(fd.day, daysInGregorianMonth(gyear, fd.month))
  return toISO(new Date(gyear, fd.month - 1, day))
}

/** Every occurrence of the given fixed dates between from and to (inclusive). */
export function fixedDatesInRange(list: FixedDate[], from: ISODate, to: ISODate): FixedOccurrence[] {
  const out: FixedOccurrence[] = []
  for (const fd of list) {
    if (fd.basis === 'hebrew') {
      const firstYear = toHDate(from).getFullYear()
      const lastYear = toHDate(to).getFullYear()
      for (let hy = firstYear; hy <= lastYear; hy++) {
        const date = hebrewOccurrence(fd, hy)
        if (!date || date < from || date > to) continue
        const years = fd.year === null ? null : hy - fd.year
        if (years !== null && years < (fd.kind === 'yahrzeit' ? 1 : 0)) continue
        out.push({ fixed: fd, date, years, key: `f${fd.id}:${date}` })
      }
    } else {
      for (let gy = fromISO(from).getFullYear(); gy <= fromISO(to).getFullYear(); gy++) {
        const date = gregorianOccurrence(fd, gy)
        if (date < from || date > to) continue
        const years = fd.year === null ? null : gy - fd.year
        if (years !== null && years < (fd.kind === 'yahrzeit' ? 1 : 0)) continue
        out.push({ fixed: fd, date, years, key: `f${fd.id}:${date}` })
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.fixed.title.localeCompare(b.fixed.title, 'he'))
}

/** The next occurrence on or after the given date (looks up to ~2 years ahead). */
export function nextOccurrence(fd: FixedDate, onOrAfter: ISODate): FixedOccurrence | null {
  return fixedDatesInRange([fd], onOrAfter, addDays(onOrAfter, 800))[0] ?? null
}

/** "ט״ו בשבט" or "15 בינואר", with the year when known. */
export function describeFixedDate(fd: FixedDate): string {
  if (fd.basis === 'hebrew') {
    const month = hebrewMonthName(fd.month, fd.year ?? undefined)
    const base = `${hebrewNumber(fd.day)} ב${month}`
    return fd.year ? `${base} ${hebrewNumber(fd.year)}` : base
  }
  const months = [
    'ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני',
    'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'
  ]
  const base = `${fd.day} ב${months[fd.month - 1]}`
  return fd.year ? `${base} ${fd.year}` : base
}

/** "גיל 45", "25 שנה", "שנה 3" etc. */
export function describeYears(kind: FixedDateKind, years: number | null): string {
  if (years === null) return ''
  switch (kind) {
    case 'birthday':
      return years === 0 ? 'יום הלידה' : `גיל ${years}`
    case 'anniversary':
      return years === 1 ? 'שנה אחת' : `${years} שנים`
    case 'yahrzeit':
      return years === 1 ? 'שנה ראשונה' : `${years} שנים`
    default:
      return years === 1 ? 'שנה אחת' : `${years} שנים`
  }
}
