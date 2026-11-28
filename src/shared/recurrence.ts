import { addDays, daysInGregorianMonth, diffDays, fromISO, timeSortKey, toISO } from './dates'
import type { CalendarEvent, ISODate } from './types'

export interface Occurrence {
  event: CalendarEvent
  date: ISODate
  /** Unique per occurrence, for React keys. */
  key: string
}

const MAX_ITERATIONS = 2000

/** Weekdays a weekly series repeats on (defaults to the weekday of its first date). */
export function weeklyDays(ev: CalendarEvent): number[] {
  const days = ev.recurrence?.byWeekday?.filter((d) => d >= 0 && d <= 6) ?? []
  return days.length ? [...new Set(days)].sort() : [fromISO(ev.date).getDay()]
}

/** All dates between from and to (inclusive) on which the event occurs. */
export function occurrenceDates(ev: CalendarEvent, from: ISODate, to: ISODate): ISODate[] {
  const rec = ev.recurrence
  const last = rec?.until && rec.until < to ? rec.until : to
  const skip = new Set(ev.exdates)
  const out: ISODate[] = []
  const push = (date: ISODate) => {
    if (date >= from && date <= last && date >= ev.date && !skip.has(date)) out.push(date)
  }

  if (!rec) {
    if (ev.date >= from && ev.date <= to && !skip.has(ev.date)) out.push(ev.date)
    return out
  }

  const interval = Math.max(1, Math.floor(rec.interval))

  if (rec.freq === 'daily') {
    const k = Math.max(0, Math.ceil(diffDays(ev.date, from) / interval))
    let date = addDays(ev.date, k * interval)
    for (let i = 0; date <= last && i < MAX_ITERATIONS; i++) {
      push(date)
      date = addDays(date, interval)
    }
    return out
  }

  if (rec.freq === 'weekly') {
    // Count weeks from the Sunday of the first date; every `interval` weeks, each chosen weekday.
    const firstWeek = addDays(ev.date, -fromISO(ev.date).getDay())
    const days = weeklyDays(ev)
    const step = 7 * interval
    const k = Math.max(0, Math.floor(diffDays(firstWeek, from) / step))
    let week = addDays(firstWeek, k * step)
    for (let i = 0; week <= last && i < MAX_ITERATIONS; i++) {
      for (const d of days) push(addDays(week, d))
      week = addDays(week, step)
    }
    return out
  }

  // Monthly / yearly: same day of month; months without that day are skipped.
  const months = rec.freq === 'yearly' ? 12 * interval : interval
  const first = fromISO(ev.date)
  const day = first.getDate()
  const fromDate = fromISO(from)
  const monthsBetween =
    (fromDate.getFullYear() - first.getFullYear()) * 12 + (fromDate.getMonth() - first.getMonth())
  let n = Math.max(0, Math.floor(monthsBetween / months) * months)
  for (let i = 0; i < MAX_ITERATIONS; i++, n += months) {
    const y = first.getFullYear() + Math.floor((first.getMonth() + n) / 12)
    const m = (first.getMonth() + n) % 12
    if (day > daysInGregorianMonth(y, m + 1)) continue
    const date = toISO(new Date(y, m, day))
    if (date > last) break
    push(date)
  }
  return out
}

/** Expand events into individual occurrences between from and to, sorted by date and time. */
export function expandEvents(events: CalendarEvent[], from: ISODate, to: ISODate): Occurrence[] {
  const out: Occurrence[] = []
  for (const event of events) {
    for (const date of occurrenceDates(event, from, to)) {
      out.push({ event, date, key: `${event.id}:${date}` })
    }
  }
  return out.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      timeSortKey(a.event.allDay, a.event.startTime).localeCompare(
        timeSortKey(b.event.allDay, b.event.startTime)
      ) ||
      a.event.title.localeCompare(b.event.title, 'he')
  )
}

/** Group occurrences by date. */
export function groupByDate<T extends { date: ISODate }>(items: T[]): Map<ISODate, T[]> {
  const map = new Map<ISODate, T[]>()
  for (const item of items) {
    const list = map.get(item.date)
    if (list) list.push(item)
    else map.set(item.date, [item])
  }
  return map
}

const DAY_NAMES = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']

/** "כל שבוע", "כל שבועיים בימים ב׳, ד׳", "כל 3 ימים"… */
export function describeRecurrence(ev: CalendarEvent): string {
  const r = ev.recurrence
  if (!r) return ''
  const n = r.interval
  const every = (one: string, two: string, many: string) => (n === 1 ? `כל ${one}` : n === 2 ? `כל ${two}` : `כל ${n} ${many}`)
  switch (r.freq) {
    case 'daily':
      return n === 1 ? 'כל יום' : n === 2 ? 'כל יומיים' : `כל ${n} ימים`
    case 'weekly': {
      const base = every('שבוע', 'שבועיים', 'שבועות')
      const days = weeklyDays(ev)
      const custom = r.byWeekday && r.byWeekday.length > 0 && !(days.length === 1 && days[0] === fromISO(ev.date).getDay())
      return custom ? `${base}, בימים ${days.map((d) => DAY_NAMES[d]).join(', ')}` : base
    }
    case 'monthly':
      return every('חודש', 'חודשיים', 'חודשים')
    case 'yearly':
      return every('שנה', 'שנתיים', 'שנים')
  }
}
