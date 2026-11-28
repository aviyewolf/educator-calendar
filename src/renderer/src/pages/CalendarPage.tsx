import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { api } from '@/lib/api'
import { useLoad, useNow, useOpenDialog } from '@/lib/data'
import { buildWeeks, MonthGrid, type DayData } from '@/components/MonthGrid'
import { WeekView } from '@/components/WeekView'
import { DayPanel } from '@/components/DayPanel'
import { Button, ErrorNote, IconButton, Segmented } from '@/components/ui'
import {
  addDays,
  daysInGregorianMonth,
  formatGregorian,
  fromISO,
  GREG_MONTHS_HE,
  toISO,
  todayISO,
  weekStart
} from '@shared/dates'
import {
  hebrewMonthName,
  hebrewMonthRange,
  hebrewNumber,
  holidaysInRange,
  nextHebrewMonth,
  prevHebrewMonth,
  toHDate
} from '@shared/hebrew'
import { expandEvents, groupByDate, type Occurrence } from '@shared/recurrence'
import { fixedDatesInRange, type FixedOccurrence } from '@shared/fixedDates'
import { hasEnded, notesByOccurrence, occurrenceStatus } from '@shared/sessions'
import type { CalendarBasis, ISODate, Task } from '@shared/types'

type View = 'month' | 'week'

function gregorianMonthRange(d: ISODate): { start: ISODate; end: ISODate } {
  const g = fromISO(d)
  const y = g.getFullYear()
  const m = g.getMonth()
  return { start: toISO(new Date(y, m, 1)), end: toISO(new Date(y, m, daysInGregorianMonth(y, m + 1))) }
}

/** "מרחשון–כסלו תשפ״ז" */
function hebrewSpan(start: ISODate, end: ISODate): string {
  const a = toHDate(start)
  const b = toHDate(end)
  const am = hebrewMonthName(a.getMonth(), a.getFullYear())
  const bm = hebrewMonthName(b.getMonth(), b.getFullYear())
  if (a.getFullYear() !== b.getFullYear()) {
    return `${am} ${hebrewNumber(a.getFullYear())} – ${bm} ${hebrewNumber(b.getFullYear())}`
  }
  return am === bm ? `${am} ${hebrewNumber(a.getFullYear())}` : `${am}–${bm} ${hebrewNumber(a.getFullYear())}`
}

/** "נובמבר–דצמבר 2026" */
function gregorianSpan(start: ISODate, end: ISODate): string {
  const a = fromISO(start)
  const b = fromISO(end)
  const am = GREG_MONTHS_HE[a.getMonth()]
  const bm = GREG_MONTHS_HE[b.getMonth()]
  if (a.getFullYear() !== b.getFullYear()) return `${am} ${a.getFullYear()} – ${bm} ${b.getFullYear()}`
  return am === bm ? `${am} ${a.getFullYear()}` : `${am}–${bm} ${a.getFullYear()}`
}

export function CalendarPage() {
  const openDialog = useOpenDialog()
  const now = useNow()
  const today = todayISO()
  const [view, setView] = useState<View>('month')
  const [basis, setBasis] = useState<CalendarBasis>('hebrew')
  const [anchor, setAnchor] = useState<ISODate>(today)
  const [selected, setSelected] = useState<ISODate>(today)

  // The period being shown and the days on screen.
  const period = useMemo(() => {
    if (view === 'week') {
      const start = weekStart(anchor)
      const end = addDays(start, 6)
      return {
        start,
        end,
        title: hebrewSpan(start, end),
        subtitle: `${formatGregorian(start, false)} – ${formatGregorian(end)}`
      }
    }
    if (basis === 'hebrew') {
      const r = hebrewMonthRange(anchor)
      return { start: r.start, end: r.end, title: r.label, subtitle: gregorianSpan(r.start, r.end) }
    }
    const r = gregorianMonthRange(anchor)
    return { start: r.start, end: r.end, title: gregorianSpan(r.start, r.end), subtitle: hebrewSpan(r.start, r.end) }
  }, [view, basis, anchor])

  const weeks = useMemo(() => buildWeeks(period.start, period.end), [period])
  const gridStart = weeks[0][0]
  const gridEnd = weeks[weeks.length - 1][6]

  const events = useLoad(() => api.events.listInRange(gridStart, gridEnd), [gridStart, gridEnd])
  const fixed = useLoad(() => api.fixedDates.list(), [])
  const tasks = useLoad(() => api.tasks.list(), [])
  const sessions = useLoad(() => api.sessions.listInRange(gridStart, gridEnd), [gridStart, gridEnd])

  const data: DayData = useMemo(() => {
    const taskMap = new Map<ISODate, Task[]>()
    for (const t of tasks.data ?? []) {
      if (!t.dueDate) continue
      const list = taskMap.get(t.dueDate) ?? []
      list.push(t)
      taskMap.set(t.dueDate, list)
    }
    const notes = notesByOccurrence(sessions.data ?? [])
    return {
      notes,
      status: (o: Occurrence) => occurrenceStatus(o, notes, now),
      holidays: holidaysInRange(gridStart, gridEnd),
      events: groupByDate(expandEvents(events.data ?? [], gridStart, gridEnd)),
      fixed: groupByDate(fixedDatesInRange(fixed.data ?? [], gridStart, gridEnd)),
      tasks: taskMap
    }
  }, [events.data, fixed.data, tasks.data, sessions.data, gridStart, gridEnd, now])

  const move = (dir: 1 | -1) => {
    let next: ISODate
    if (view === 'week') next = addDays(anchor, 7 * dir)
    else if (basis === 'hebrew') next = dir === 1 ? nextHebrewMonth(anchor) : prevHebrewMonth(anchor)
    else {
      const g = fromISO(anchor)
      next = toISO(new Date(g.getFullYear(), g.getMonth() + dir, 1))
    }
    setAnchor(next)
    // Keep the selected day inside the visible period.
    if (view === 'week') setSelected(addDays(selected, 7 * dir))
    else setSelected(next <= today && today <= (basis === 'hebrew' ? hebrewMonthRange(next).end : gregorianMonthRange(next).end) ? today : next)
  }

  const goToday = () => {
    setAnchor(today)
    setSelected(today)
  }

  const select = (d: ISODate) => {
    setSelected(d)
    if (d < period.start || d > period.end) setAnchor(d)
  }

  const summarize = (o: Occurrence) => openDialog({ type: 'session', event: o.event, date: o.date })
  // A student meeting that already took place opens its summary; anything else opens the meeting itself.
  const openEvent = (o: Occurrence) =>
    o.event.kind === 'student' && hasEnded(o.event, o.date, now)
      ? summarize(o)
      : openDialog({ type: 'event', event: o.event, occurrenceDate: o.date })
  const openFixed = (o: FixedOccurrence) => openDialog({ type: 'fixed', fixed: o.fixed })
  const openTask = (t: Task) => openDialog({ type: 'task', task: t })
  const newEvent = (d: ISODate) => openDialog({ type: 'event', date: d })

  const error = events.error ?? fixed.error ?? tasks.error ?? sessions.error

  return (
    <div className="flex h-full flex-col gap-4 p-5">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <IconButton label={view === 'week' ? 'השבוע הקודם' : 'החודש הקודם'} onClick={() => move(-1)}>
            <ChevronRight className="size-6" />
          </IconButton>
          <IconButton label={view === 'week' ? 'השבוע הבא' : 'החודש הבא'} onClick={() => move(1)}>
            <ChevronLeft className="size-6" />
          </IconButton>
        </div>
        <div className="me-auto">
          <h1 className="text-[1.9rem] leading-tight font-extrabold text-brand-900">{period.title}</h1>
          <div className="text-muted">{period.subtitle}</div>
        </div>
        <Button onClick={goToday}>היום</Button>
        {view === 'month' && (
          <Segmented
            value={basis}
            onChange={setBasis}
            options={[
              { value: 'hebrew', label: 'חודש עברי' },
              { value: 'gregorian', label: 'חודש לועזי' }
            ]}
          />
        )}
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'month', label: 'חודש' },
            { value: 'week', label: 'שבוע' }
          ]}
        />
      </header>

      <ErrorNote message={error} />

      <div className="flex min-h-0 flex-1 gap-4">
        <div className="min-w-0 flex-1">
          {view === 'month' ? (
            <MonthGrid
              weeks={weeks}
              rangeStart={period.start}
              rangeEnd={period.end}
              basis={basis}
              today={today}
              selected={selected}
              data={data}
              onSelect={select}
              onCreate={newEvent}
              onOpenEvent={openEvent}
              onOpenFixed={openFixed}
            />
          ) : (
            <WeekView
              days={weeks[0]}
              today={today}
              selected={selected}
              data={data}
              onSelect={select}
              onCreate={newEvent}
              onOpenEvent={openEvent}
              onOpenFixed={openFixed}
              onOpenTask={openTask}
            />
          )}
        </div>
        <DayPanel
          date={selected}
          data={data}
          onNewEvent={() => newEvent(selected)}
          onNewTask={() => openDialog({ type: 'task', dueDate: selected })}
          onOpenEvent={openEvent}
          onSummarize={summarize}
          onOpenFixed={openFixed}
          onOpenTask={openTask}
        />
      </div>
    </div>
  )
}
