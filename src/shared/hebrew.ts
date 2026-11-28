import { HDate, HebrewCalendar, flags, gematriya, gematriyaStrToNum, type Event } from '@hebcal/core'
import { addDays, fromISO, toISO } from './dates'
import type { ISODate } from './types'

export { HDate }

const MONTH_NAMES: Record<number, string> = {
  1: 'ניסן',
  2: 'אייר',
  3: 'סיוון',
  4: 'תמוז',
  5: 'אב',
  6: 'אלול',
  7: 'תשרי',
  8: 'מרחשון',
  9: 'כסלו',
  10: 'טבת',
  11: 'שבט',
  12: 'אדר א׳',
  13: 'אדר ב׳'
}

export function isLeapYear(year: number): boolean {
  return HDate.isLeapYear(year)
}

/** Month name for a given year (Adar is "אדר" in a regular year, "אדר א׳" in a leap year). */
export function hebrewMonthName(month: number, year?: number): string {
  if (month === 12 && year !== undefined && !HDate.isLeapYear(year)) return 'אדר'
  return MONTH_NAMES[month] ?? ''
}

/** Months of a Hebrew year in calendar order (starting with Tishrei). */
export function hebrewMonthsOfYear(year: number): { month: number; name: string }[] {
  const order = HDate.isLeapYear(year)
    ? [7, 8, 9, 10, 11, 12, 13, 1, 2, 3, 4, 5, 6]
    : [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6]
  return order.map((month) => ({ month, name: hebrewMonthName(month, year) }))
}

/** Month list for when the year is unknown: Adar appears as "אדר א׳" and "אדר / אדר ב׳". */
export function hebrewMonthsAnyYear(): { month: number; name: string }[] {
  return [7, 8, 9, 10, 11, 12, 13, 1, 2, 3, 4, 5, 6].map((month) => ({
    month,
    name: month === 13 ? 'אדר / אדר ב׳' : MONTH_NAMES[month]
  }))
}

export function hebrewDaysInMonth(month: number, year: number): number {
  return HDate.daysInMonth(month, year)
}

export function toHDate(s: ISODate): HDate {
  return new HDate(fromISO(s))
}

export function fromHDate(hd: HDate): ISODate {
  return toISO(hd.greg())
}

/** "י״ח" */
export function hebrewNumber(n: number): string {
  return gematriya(n)
}

/** Parses "תש״מ", "התש״מ", "5740" or "740" into a full Hebrew year, or null. */
export function parseHebrewYear(input: string): number | null {
  const s = input.trim()
  if (!s) return null
  let n: number
  if (/^\d+$/.test(s)) {
    n = Number(s)
  } else {
    n = gematriyaStrToNum(s.replace(/["'״׳]/g, (c) => (c === '"' ? '״' : c === "'" ? '׳' : c)))
  }
  if (!Number.isFinite(n) || n <= 0) return null
  if (n < 1000) n += 5000
  return n >= 5000 && n <= 6000 ? n : null
}

/** "י״ח כסלו תשפ״ז" */
export function formatHebrew(s: ISODate, withYear = true): string {
  const hd = toHDate(s)
  const base = `${gematriya(hd.getDate())} ${hebrewMonthName(hd.getMonth(), hd.getFullYear())}`
  return withYear ? `${base} ${gematriya(hd.getFullYear())}` : base
}

export interface HebrewMonthRange {
  month: number
  year: number
  start: ISODate
  end: ISODate
  /** "כסלו תשפ״ז" */
  label: string
}

/** The Hebrew month containing the given date. */
export function hebrewMonthRange(s: ISODate): HebrewMonthRange {
  const hd = toHDate(s)
  const month = hd.getMonth()
  const year = hd.getFullYear()
  const start = fromHDate(new HDate(1, month, year))
  const end = fromHDate(new HDate(HDate.daysInMonth(month, year), month, year))
  return { month, year, start, end, label: `${hebrewMonthName(month, year)} ${gematriya(year)}` }
}

export function nextHebrewMonth(s: ISODate): ISODate {
  return addDays(hebrewMonthRange(s).end, 1)
}

export function prevHebrewMonth(s: ISODate): ISODate {
  return hebrewMonthRange(addDays(hebrewMonthRange(s).start, -1)).start
}

export type HolidayCategory =
  | 'yomtov'
  | 'majorFast'
  | 'minorFast'
  | 'erev'
  | 'cholHamoed'
  | 'roshChodesh'
  | 'modern'
  | 'minor'
  | 'parasha'
  | 'specialShabbat'
  | 'other'

export interface DayHoliday {
  title: string
  category: HolidayCategory
}

const HIDDEN_FLAGS =
  flags.SHABBAT_MEVARCHIM |
  flags.MOLAD |
  flags.OMER_COUNT |
  flags.HEBREW_DATE |
  flags.DAF_YOMI |
  flags.YOM_KIPPUR_KATAN

function categorize(ev: Event): HolidayCategory {
  const f = ev.getFlags()
  if (f & flags.CHAG) return 'yomtov'
  if (f & flags.MAJOR_FAST) return 'majorFast'
  if (f & flags.EREV) return 'erev'
  if (f & flags.CHOL_HAMOED) return 'cholHamoed'
  if (f & flags.ROSH_CHODESH) return 'roshChodesh'
  if (f & flags.MODERN_HOLIDAY) return 'modern'
  if (f & flags.MINOR_FAST) return 'minorFast'
  if (f & flags.PARSHA_HASHAVUA) return 'parasha'
  if (f & flags.SPECIAL_SHABBAT) return 'specialShabbat'
  if (f & flags.MINOR_HOLIDAY) return 'minor'
  return 'other'
}

const CATEGORY_ORDER: HolidayCategory[] = [
  'yomtov',
  'majorFast',
  'erev',
  'cholHamoed',
  'modern',
  'minor',
  'minorFast',
  'roshChodesh',
  'specialShabbat',
  'parasha',
  'other'
]

const holidayCache = new Map<string, Map<ISODate, DayHoliday[]>>()

/** Israeli holidays, fasts, Rosh Chodesh and the weekly parasha for each date in the range. */
export function holidaysInRange(from: ISODate, to: ISODate): Map<ISODate, DayHoliday[]> {
  const key = `${from}|${to}`
  const cached = holidayCache.get(key)
  if (cached) return cached

  const events = HebrewCalendar.calendar({
    start: fromISO(from),
    end: fromISO(to),
    il: true,
    sedrot: true
  })
  const result = new Map<ISODate, DayHoliday[]>()
  for (const ev of events) {
    if (ev.getFlags() & HIDDEN_FLAGS) continue
    const date = fromHDate(ev.getDate())
    const list = result.get(date) ?? []
    // Hebcal writes "חשון"; the calendar uses the full name "מרחשון".
    const title = ev.render('he-x-NoNikud').replace(/חשו?ון/g, 'מרחשון')
    if (!list.some((h) => h.title === title)) list.push({ title, category: categorize(ev) })
    result.set(date, list)
  }
  for (const list of result.values()) {
    list.sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category))
  }
  if (holidayCache.size > 50) holidayCache.clear()
  holidayCache.set(key, result)
  return result
}

/** A day of rest: Shabbat or Yom Tov. */
export function isRestDay(s: ISODate, holidays: DayHoliday[] | undefined): boolean {
  return fromISO(s).getDay() === 6 || !!holidays?.some((h) => h.category === 'yomtov')
}
