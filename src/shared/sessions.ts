import { addDays, toISO } from './dates'
import { expandEvents, occurrenceDates, type Occurrence } from './recurrence'
import type { CalendarEvent, ISODate, SessionNote } from './types'

/** How far back unsummarised meetings are still offered for summary. */
export const PENDING_LOOKBACK_DAYS = 60

export const occurrenceKey = (eventId: number, date: ISODate): string => `${eventId}:${date}`

function clock(now: Date): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

/** True once the occurrence is over (all-day meetings end with the day). */
export function hasEnded(ev: CalendarEvent, date: ISODate, now: Date): boolean {
  const today = toISO(now)
  if (date < today) return true
  if (date > today || ev.allDay) return false
  const end = ev.endTime ?? ev.startTime
  return !!end && end <= clock(now)
}

/** Index of the summaries by occurrence, for quick lookups. */
export function notesByOccurrence(notes: SessionNote[]): Map<string, SessionNote> {
  const map = new Map<string, SessionNote>()
  for (const n of notes) if (n.eventId !== null) map.set(occurrenceKey(n.eventId, n.date), n)
  return map
}

/**
 * Student meetings that have ended and have no summary yet. Occurrences from
 * before the meeting was added to the calendar are ignored, so entering a
 * series that started in the past doesn't flood the list.
 */
export function pendingSessions(
  events: CalendarEvent[],
  notes: SessionNote[],
  now: Date,
  lookbackDays = PENDING_LOOKBACK_DAYS
): Occurrence[] {
  const today = toISO(now)
  const windowStart = addDays(today, -lookbackDays)
  const noted = notesByOccurrence(notes)
  const out: Occurrence[] = []
  for (const event of events) {
    if (event.kind !== 'student') continue
    const created = event.createdAt ? toISO(new Date(event.createdAt)) : windowStart
    const from = created > windowStart ? created : windowStart
    for (const date of occurrenceDates(event, from, today)) {
      if (!hasEnded(event, date, now)) continue
      if (noted.has(occurrenceKey(event.id, date))) continue
      out.push({ event, date, key: occurrenceKey(event.id, date) })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.event.startTime ?? '').localeCompare(b.event.startTime ?? ''))
}

export type OccurrenceStatus = 'summarized' | 'missed' | 'pending' | 'upcoming'

/** Where a student meeting occurrence stands; null for regular meetings. */
export function occurrenceStatus(
  occ: Occurrence,
  notes: Map<string, SessionNote>,
  now: Date
): OccurrenceStatus | null {
  if (occ.event.kind !== 'student') return null
  const note = notes.get(occurrenceKey(occ.event.id, occ.date))
  if (note) return note.status === 'missed' ? 'missed' : 'summarized'
  return hasEnded(occ.event, occ.date, now) ? 'pending' : 'upcoming'
}

/** The next occurrence that hasn't ended yet, looking up to ~4 months ahead. */
export function nextOccurrence(events: CalendarEvent[], now: Date): Occurrence | null {
  const today = toISO(now)
  return expandEvents(events, today, addDays(today, 120)).find((o) => !hasEnded(o.event, o.date, now)) ?? null
}
