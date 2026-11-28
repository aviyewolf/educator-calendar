import { useEffect, useRef, useState, type ReactNode } from 'react'
import { addDays, fromISO, GREG_MONTHS_HE, WEEKDAYS_HE } from '@shared/dates'
import { hebrewMonthName, hebrewNumber, isRestDay, toHDate, type DayHoliday } from '@shared/hebrew'
import type { FixedOccurrence } from '@shared/fixedDates'
import type { Occurrence } from '@shared/recurrence'
import type { OccurrenceStatus } from '@shared/sessions'
import type { CalendarBasis, ISODate, SessionNote, Task } from '@shared/types'
import { EventChip, FixedChip, HolidayChip, TaskChip } from './items'

/** Approximate heights (px) used to decide how many items fit in a day cell. */
const CELL_HEADER = 46
const ITEM_HEIGHT = 21

export interface DayData {
  holidays: Map<ISODate, DayHoliday[]>
  events: Map<ISODate, Occurrence[]>
  fixed: Map<ISODate, FixedOccurrence[]>
  tasks: Map<ISODate, Task[]>
  /** Session summaries keyed by occurrence. */
  notes: Map<string, SessionNote>
  /** Status of a student meeting occurrence (null for regular meetings). */
  status: (o: Occurrence) => OccurrenceStatus | null
}

export function buildWeeks(start: ISODate, end: ISODate): ISODate[][] {
  const weeks: ISODate[][] = []
  let d = addDays(start, -fromISO(start).getDay())
  while (d <= end) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)))
    d = addDays(d, 7)
  }
  return weeks
}

export function MonthGrid({
  weeks,
  rangeStart,
  rangeEnd,
  basis,
  today,
  selected,
  data,
  onSelect,
  onCreate,
  onOpenEvent,
  onOpenFixed
}: {
  weeks: ISODate[][]
  rangeStart: ISODate
  rangeEnd: ISODate
  basis: CalendarBasis
  today: ISODate
  selected: ISODate
  data: DayData
  onSelect: (d: ISODate) => void
  onCreate: (d: ISODate) => void
  onOpenEvent: (o: Occurrence) => void
  onOpenFixed: (o: FixedOccurrence) => void
}) {
  const gridRef = useRef<HTMLDivElement>(null)
  const [rowHeight, setRowHeight] = useState(120)
  useEffect(() => {
    const el = gridRef.current
    if (!el) return
    const obs = new ResizeObserver(() => setRowHeight(el.clientHeight / weeks.length))
    obs.observe(el)
    return () => obs.disconnect()
  }, [weeks.length])
  const fit = Math.max(1, Math.floor((rowHeight - CELL_HEADER) / ITEM_HEIGHT))

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-sm">
      <div className="grid grid-cols-7 border-b border-line bg-brand-50/60">
        {WEEKDAYS_HE.map((name, i) => (
          <div key={name} className={`py-2.5 text-center text-sm font-bold ${i === 6 ? 'text-leaf-700' : 'text-brand-800'}`}>
            {name}
          </div>
        ))}
      </div>
      <div ref={gridRef} className="grid min-h-0 flex-1" style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
        {weeks.map((week) => (
          <div key={week[0]} className="grid min-h-0 grid-cols-7 border-b border-line last:border-b-0">
            {week.map((date) => (
              <DayCell
                key={date}
                date={date}
                inRange={date >= rangeStart && date <= rangeEnd}
                basis={basis}
                isToday={date === today}
                isSelected={date === selected}
                data={data}
                fit={fit}
                onSelect={onSelect}
                onCreate={onCreate}
                onOpenEvent={onOpenEvent}
                onOpenFixed={onOpenFixed}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function DayCell({
  date,
  inRange,
  basis,
  isToday,
  isSelected,
  data,
  fit,
  onSelect,
  onCreate,
  onOpenEvent,
  onOpenFixed
}: {
  date: ISODate
  inRange: boolean
  basis: CalendarBasis
  isToday: boolean
  isSelected: boolean
  data: DayData
  fit: number
  onSelect: (d: ISODate) => void
  onCreate: (d: ISODate) => void
  onOpenEvent: (o: Occurrence) => void
  onOpenFixed: (o: FixedOccurrence) => void
}) {
  const hd = toHDate(date)
  const g = fromISO(date)
  const holidays = (data.holidays.get(date) ?? []).filter((h) => h.category !== 'specialShabbat')
  const events = data.events.get(date) ?? []
  const fixed = data.fixed.get(date) ?? []
  const tasks = (data.tasks.get(date) ?? []).filter((t) => !t.done)
  const rest = isRestDay(date, holidays)

  // Mark where the *other* calendar's month begins.
  const otherMonthStart =
    basis === 'hebrew'
      ? g.getDate() === 1
        ? GREG_MONTHS_HE[g.getMonth()]
        : null
      : hd.getDate() === 1
        ? hebrewMonthName(hd.getMonth(), hd.getFullYear())
        : null

  type Item = { key: string; node: ReactNode }
  const items: Item[] = [
    ...holidays.map((h) => ({ key: `h${h.title}`, node: <HolidayChip holiday={h} compact /> })),
    ...fixed.map((f) => ({ key: f.key, node: <FixedChip occ={f} compact onClick={() => onOpenFixed(f)} /> })),
    ...events.map((o) => ({ key: o.key, node: <EventChip occ={o} status={data.status(o)} onClick={() => onOpenEvent(o)} /> })),
    ...tasks.map((t) => ({ key: `t${t.id}`, node: <TaskChip task={t} onClick={() => onSelect(date)} /> }))
  ]
  // If everything fits show it all; otherwise keep the last line for "+N".
  const shown = items.length <= fit ? items : items.slice(0, Math.max(0, fit - 1))
  const hidden = items.length - shown.length

  const primary = basis === 'hebrew' ? hebrewNumber(hd.getDate()) : String(g.getDate())
  const secondary = basis === 'hebrew' ? String(g.getDate()) : hebrewNumber(hd.getDate())

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(date)}
      onDoubleClick={() => onCreate(date)}
      onKeyDown={(e) => e.key === 'Enter' && onSelect(date)}
      className={`group relative flex min-h-0 flex-col gap-0.5 overflow-hidden border-s border-line p-1.5 text-start transition first:border-s-0 ${
        rest ? 'bg-leaf-50/50' : 'bg-white'
      } ${inRange ? '' : 'opacity-45'} ${isSelected ? 'z-10 ring-2 ring-brand-500 ring-inset' : 'hover:bg-brand-50/50'}`}
    >
      <div className="mb-0.5 flex items-start justify-between gap-1">
        <span
          className={`flex h-8 min-w-8 items-center justify-center rounded-full px-1.5 text-[1.15rem] leading-none font-bold ${
            isToday ? 'bg-brand-600 text-white' : 'text-brand-900'
          }`}
        >
          {primary}
        </span>
        <span className="flex items-center gap-1 pt-1 text-[0.8rem] text-muted">
          {otherMonthStart && <span className="rounded bg-brand-100 px-1 font-semibold text-brand-800">{otherMonthStart}</span>}
          <span className="tabular-nums">{secondary}</span>
        </span>
      </div>
      {shown.map((i) => (
        <div key={i.key}>{i.node}</div>
      ))}
      {hidden > 0 && <div className="px-1 text-[0.78rem] font-semibold text-brand-700">+{hidden} נוספים</div>}
    </div>
  )
}
