import { addDays, daysInGregorianMonth, diffDays, fromISO, timeSortKey, toISO } from './dates'
import type { CalendarEvent, ISODate } from './types'

export interface Occurrence {
  event: CalendarEvent
  date: ISODate
  /** Unique per occurrence, for React keys. */
  key: string
}

const MAX_ITERATIONS = 2000

/** All dates between from and to (inclusive) on which the event occurs. */
export function occurrenceDates(ev: CalendarEvent, from: ISODate, to: ISODate): ISODate[] {
  const rec = ev.recurrence
  const last = rec?.until && rec.until < to ? rec.until : to
  const skip = new Set(ev.exdates)
  const out: ISODate[] = []

  if (!rec) {
    if (ev.date >= from && ev.date <= to && !skip.has(ev.date)) out.push(ev.date)
    return out
  }

  const interval = Math.max(1, Math.floor(rec.interval))

  if (rec.freq === 'weekly') {
    const step = 7 * interval
    const k = Math.max(0, Math.ceil(diffDays(ev.date, from) / step))
    let date = addDays(ev.date, k * step)
    for (let i = 0; date <= last && i < MAX_ITERATIONS; i++) {
      if (!skip.has(date)) out.push(date)
      date = addDays(date, step)
    }
    return out
  }

  // Monthly: same day of month; months without that day are skipped.
  const start = fromISO(ev.date)
  const day = start.getDate()
  const fromDate = fromISO(from)
  const monthsBetween =
    (fromDate.getFullYear() - start.getFullYear()) * 12 + (fromDate.getMonth() - start.getMonth())
  let n = Math.max(0, Math.floor(monthsBetween / interval) * interval)
  for (let i = 0; i < MAX_ITERATIONS; i++, n += interval) {
    const y = start.getFullYear() + Math.floor((start.getMonth() + n) / 12)
    const m = (start.getMonth() + n) % 12
    if (day > daysInGregorianMonth(y, m + 1)) continue
    const date = toISO(new Date(y, m, day))
    if (date > last) break
    if (date >= from && date >= ev.date && !skip.has(date)) out.push(date)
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

export function describeRecurrence(ev: CalendarEvent): string {
  const r = ev.recurrence
  if (!r) return ''
  let s: string
  if (r.freq === 'weekly') s = r.interval === 1 ? 'כל שבוע' : r.interval === 2 ? 'כל שבועיים' : `כל ${r.interval} שבועות`
  else s = r.interval === 1 ? 'כל חודש' : r.interval === 2 ? 'כל חודשיים' : `כל ${r.interval} חודשים`
  return s
}
