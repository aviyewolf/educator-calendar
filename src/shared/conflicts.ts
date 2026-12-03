import { addDays } from './dates'
import { expandEvents, groupByDate, occurrenceDates } from './recurrence'
import type { CalendarEvent, ISODate } from './types'

/** Length assumed for something with a start time but no end time. */
const DEFAULT_MINUTES = 30
/** How far ahead a recurring series is checked for clashes. */
export const CONFLICT_LOOKAHEAD_DAYS = 56

export interface Conflict {
  date: ISODate
  other: CalendarEvent
}

function minutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/** [start, end) in minutes, or null for all-day items. */
function span(ev: CalendarEvent): [number, number] | null {
  if (ev.allDay || !ev.startTime) return null
  const start = minutes(ev.startTime)
  const end = ev.endTime ? minutes(ev.endTime) : start + DEFAULT_MINUTES
  return [start, end > start ? end : start + DEFAULT_MINUTES]
}

/** Two items on the same day clash if their times overlap; an all-day item clashes with everything that day. */
export function overlaps(a: CalendarEvent, b: CalendarEvent): boolean {
  const sa = span(a)
  const sb = span(b)
  if (!sa || !sb) return true
  return sa[0] < sb[1] && sb[0] < sa[1]
}

/** The dates checked for a draft: the date itself, or upcoming occurrences of a series. */
export function conflictWindow(draft: CalendarEvent, today: ISODate): { from: ISODate; to: ISODate } {
  if (!draft.recurrence) return { from: draft.date, to: draft.date }
  const from = draft.date > today ? draft.date : today
  const to = addDays(from, CONFLICT_LOOKAHEAD_DAYS)
  return { from, to: draft.recurrence.until && draft.recurrence.until < to ? draft.recurrence.until : to }
}

/**
 * Everything already in the calendar that overlaps the draft (a new or edited
 * appointment). `others` must cover the window from conflictWindow(); the
 * draft itself (same id) is ignored.
 */
export function findConflicts(draft: CalendarEvent, others: CalendarEvent[], today: ISODate): Conflict[] {
  const { from, to } = conflictWindow(draft, today)
  if (to < from) return []
  const byDate = groupByDate(expandEvents(others.filter((o) => o.id !== draft.id), from, to))
  const out: Conflict[] = []
  for (const date of occurrenceDates(draft, from, to)) {
    for (const occ of byDate.get(date) ?? []) {
      if (overlaps(draft, occ.event)) out.push({ date, other: occ.event })
    }
  }
  return out
}
