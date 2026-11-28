import { addDays, diffDays, formatGregorianShort, fromISO, toISO, WEEKDAYS_HE } from './dates'
import { describeYears, fixedDatesInRange } from './fixedDates'
import { formatHebrew, holidaysInRange } from './hebrew'
import { expandEvents } from './recurrence'
import { occurrenceKey, pendingSessions } from './sessions'
import type { AppCommand, AppSettings, CalendarEvent, FixedDate, SessionNote, Task } from './types'

export interface ReminderData {
  now: Date
  settings: AppSettings
  /** Meetings that may occur today. */
  todayEvents: CalendarEvent[]
  /** Student meetings that may have occurred within the pending-summary window. */
  studentMeetings: CalendarEvent[]
  /** Summaries within the same window. */
  notes: SessionNote[]
  fixedDates: FixedDate[]
  tasks: Task[]
  studentNames: Map<number, string>
  /** Whether a notification with this key was already shown. */
  wasSent: (key: string) => boolean
}

export interface PlannedNotification {
  /** Recorded once shown, so the notification never repeats. The first key identifies it. */
  keys: string[]
  title: string
  body: string
  command: AppCommand
}

/** Individual "write a summary" prompts are sent only for meetings that ended this recently. */
export const AFTER_MEETING_WINDOW_MIN = 180
/** No morning summary after this time (the day is mostly over). */
const MORNING_SUMMARY_UNTIL = '21:00'

function clock(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function minutesOf(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function inDays(n: number): string {
  if (n === 1) return 'מחר'
  if (n === 2) return 'מחרתיים'
  return `בעוד ${n} ימים`
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : `${n} ${many}`
}

/**
 * Decides which notifications are due right now. Pure: the caller shows them
 * and records their keys. Called every ~30 seconds, and on start-up (catching
 * up on whatever happened while the computer was off).
 */
export function planNotifications(d: ReminderData): PlannedNotification[] {
  const { now, settings } = d
  const today = toISO(now)
  const nowMin = minutesOf(clock(now))
  const afterMorning = clock(now) >= settings.morningTime
  const out: PlannedNotification[] = []
  const add = (n: PlannedNotification) => {
    if (!d.wasSent(n.keys[0])) out.push(n)
  }
  const nameOf = (ev: CalendarEvent) =>
    (ev.studentId !== null && d.studentNames.get(ev.studentId)) || ev.title.replace(/^פגישה עם /, '')

  const todays = expandEvents(d.todayEvents, today, today)
  const pending = pendingSessions(d.studentMeetings, d.notes, now)

  // 1. Morning summary of the day.
  let morningPlanned = false
  if (settings.morningSummary && afterMorning && clock(now) < MORNING_SUMMARY_UNTIL && !d.wasSent(`morning:${today}`)) {
    const meetings = todays.length
    const timed = todays.filter((o) => !o.event.allDay && o.event.startTime)
    const tasksDue = d.tasks.filter((t) => !t.done && t.dueDate !== null && t.dueDate <= today).length
    const holidays = (holidaysInRange(today, today).get(today) ?? [])
      .filter((h) => h.category !== 'parasha' && h.category !== 'specialShabbat')
      .map((h) => h.title)
    const lines: string[] = []
    if (holidays.length) lines.push(holidays.join(' · '))
    lines.push(
      meetings === 0
        ? 'אין פגישות היום.'
        : `${plural(meetings, 'פגישה אחת', 'פגישות')} היום${timed[0] ? `, הראשונה ב-${timed[0].event.startTime}` : ''}.`
    )
    if (tasksDue) lines.push(`${plural(tasksDue, 'משימה אחת', 'משימות')} לביצוע.`)
    if (pending.length) lines.push(`${plural(pending.length, 'סיכום אחד ממתין', 'סיכומים ממתינים')}.`)
    const greeting = nowMin < 12 * 60 ? 'בוקר טוב!' : nowMin < 17 * 60 ? 'צהריים טובים!' : 'ערב טוב!'
    add({
      keys: [`morning:${today}`, ...(pending.length ? [`pending:${today}`] : [])],
      title: `${greeting} יום ${WEEKDAYS_HE[now.getDay()]}, ${formatHebrew(today, false)}`,
      body: lines.join('\n'),
      command: { kind: 'today' }
    })
    morningPlanned = true
  }

  // 2. Before each timed meeting today.
  if (settings.remindBeforeMinutes > 0) {
    for (const o of todays) {
      if (o.event.allDay || !o.event.startTime) continue
      const until = minutesOf(o.event.startTime) - nowMin
      if (until <= 0 || until > settings.remindBeforeMinutes) continue
      const time = o.event.endTime ? `${o.event.startTime}–${o.event.endTime}` : o.event.startTime
      add({
        keys: [`before:${occurrenceKey(o.event.id, o.date)}`],
        title: until === 1 ? `בעוד דקה: ${o.event.title}` : `בעוד ${until} דקות: ${o.event.title}`,
        body: [time, o.event.location].filter(Boolean).join(' · '),
        command: { kind: 'event', eventId: o.event.id, date: o.date }
      })
    }
  }

  // 3. A student meeting just ended without a summary.
  const prompted = new Set<string>()
  if (settings.notifyAfterStudentMeeting) {
    for (const p of pending) {
      const end = p.event.endTime ?? p.event.startTime
      if (p.date !== today || !end) continue
      const since = nowMin - minutesOf(end)
      if (since < 0 || since > AFTER_MEETING_WINDOW_MIN) continue
      prompted.add(p.key)
      add({
        keys: [`after:${p.key}`],
        title: `הפגישה עם ${nameOf(p.event)} הסתיימה`,
        body: 'מה היה בפגישה? לחיצה כאן פותחת חלון לכתיבת כמה מילים ולהוספת משימה חדשה.',
        command: { kind: 'summarize', eventId: p.event.id, date: p.date }
      })
    }

    // 4. Catch-up: summaries still missing for meetings that were never prompted (e.g. the laptop was off).
    const unprompted = pending.filter((p) => !prompted.has(p.key) && !d.wasSent(`after:${p.key}`))
    if (unprompted.length && afterMorning && !morningPlanned && !d.wasSent(`pending:${today}`)) {
      const names = [...new Set(unprompted.map((p) => nameOf(p.event)))]
      add({
        keys: [`pending:${today}`],
        title: unprompted.length === 1 ? 'פגישה אחת ממתינה לסיכום' : `${unprompted.length} פגישות ממתינות לסיכום`,
        body: names.slice(0, 3).join(', ') + (names.length > 3 ? ' ועוד' : ''),
        command: { kind: 'students' }
      })
    }
  }

  // 5. Birthdays, anniversaries and memorial days: on the day, and N days before.
  if (afterMorning) {
    for (const occ of fixedDatesInRange(d.fixedDates, today, addDays(today, 60))) {
      const days = diffDays(today, occ.date)
      const fd = occ.fixed
      const years = describeYears(fd.kind, occ.years)
      if (days === 0) {
        add({
          keys: [`fixed:${fd.id}:${occ.date}:day`],
          title: `היום: ${fd.title}`,
          body: [formatHebrew(occ.date), years].filter(Boolean).join(' · '),
          command: { kind: 'today' }
        })
      } else if (fd.remindDaysBefore > 0 && days <= fd.remindDaysBefore) {
        add({
          keys: [`fixed:${fd.id}:${occ.date}:before`],
          title: `${fd.title} · ${inDays(days)}`,
          body: [
            `יום ${WEEKDAYS_HE[fromISO(occ.date).getDay()]}, ${formatHebrew(occ.date, false)} (${formatGregorianShort(occ.date)})`,
            years
          ]
            .filter(Boolean)
            .join(' · '),
          command: { kind: 'today' }
        })
      }
    }
  }

  return out
}
