import { MapPin, Repeat, UserRound } from 'lucide-react'
import { formatGregorian, WEEKDAYS_HE, fromISO } from '@shared/dates'
import { formatHebrew, isRestDay } from '@shared/hebrew'
import type { FixedOccurrence } from '@shared/fixedDates'
import type { Occurrence } from '@shared/recurrence'
import type { ISODate, Task } from '@shared/types'
import { FixedChip, HolidayChip, StatusMark } from './items'
import type { DayData } from './MonthGrid'
import { TaskRow } from './TaskRow'

export function WeekView({
  days,
  today,
  selected,
  data,
  onSelect,
  onCreate,
  onOpenEvent,
  onOpenFixed,
  onOpenTask
}: {
  days: ISODate[]
  today: ISODate
  selected: ISODate
  data: DayData
  onSelect: (d: ISODate) => void
  onCreate: (d: ISODate) => void
  onOpenEvent: (o: Occurrence) => void
  onOpenFixed: (o: FixedOccurrence) => void
  onOpenTask: (t: Task) => void
}) {
  return (
    <div className="grid h-full grid-cols-7 gap-2">
      {days.map((date) => {
        const holidays = data.holidays.get(date) ?? []
        const events = data.events.get(date) ?? []
        const fixed = data.fixed.get(date) ?? []
        const tasks = data.tasks.get(date) ?? []
        const isToday = date === today
        const rest = isRestDay(date, holidays)
        return (
          <div
            key={date}
            onClick={() => onSelect(date)}
            onDoubleClick={() => onCreate(date)}
            className={`flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition ${
              date === selected ? 'border-brand-500 ring-2 ring-brand-200' : 'border-line'
            }`}
          >
            <div className={`border-b border-line px-3 py-2.5 ${isToday ? 'bg-brand-600 text-white' : rest ? 'bg-leaf-50' : 'bg-brand-50/60'}`}>
              <div className={`text-sm font-semibold ${isToday ? 'text-brand-100' : 'text-muted'}`}>
                {WEEKDAYS_HE[fromISO(date).getDay()]}
              </div>
              <div className="text-lg font-bold">{formatHebrew(date, false)}</div>
              <div className={`text-sm ${isToday ? 'text-brand-100' : 'text-muted'}`}>{formatGregorian(date, false)}</div>
            </div>
            <div className="scroll-thin flex flex-1 flex-col gap-1.5 overflow-y-auto p-2">
              {holidays.map((h) => (
                <HolidayChip key={h.title} holiday={h} />
              ))}
              {fixed.map((f) => (
                <FixedChip key={f.key} occ={f} onClick={() => onOpenFixed(f)} />
              ))}
              {events.map((o) => {
                const status = data.status(o)
                return (
                <button
                  key={o.key}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onOpenEvent(o)
                  }}
                  className={`rounded-xl px-2.5 py-2 text-start transition ${
                    o.event.allDay
                      ? 'bg-brand-600 text-white hover:bg-brand-700'
                      : status === 'pending'
                        ? 'border-s-4 border-amber-500 bg-amber-50 hover:bg-amber-100'
                        : status
                          ? 'border-s-4 border-leaf-500 bg-leaf-50 hover:bg-leaf-100'
                          : 'border-s-4 border-brand-500 bg-brand-50 hover:bg-brand-100'
                  }`}
                >
                  {!o.event.allDay && (
                    <div className="text-sm font-bold whitespace-nowrap text-brand-700 tabular-nums">
                      <bdi dir="ltr">
                        {o.event.startTime}
                        {o.event.endTime && `–${o.event.endTime}`}
                      </bdi>
                    </div>
                  )}
                  <div className="flex items-center gap-1 leading-snug font-semibold">
                    {o.event.kind === 'student' && <UserRound className="size-3.5 shrink-0 opacity-70" />}
                    <span>{o.event.title}</span>
                    <StatusMark status={status} size="md" />
                    {!status && o.event.recurrence && <Repeat className="size-3.5 shrink-0 opacity-60" />}
                  </div>
                  {status === 'pending' && <div className="text-sm font-semibold text-amber-700">ממתינה לסיכום</div>}
                  {o.event.location && (
                    <div className={`mt-0.5 flex items-center gap-1 text-sm ${o.event.allDay ? 'text-brand-100' : 'text-muted'}`}>
                      <MapPin className="size-3.5" />
                      {o.event.location}
                    </div>
                  )}
                </button>
                )
              })}
              {tasks.map((t) => (
                <TaskRow key={t.id} task={t} compact onOpen={() => onOpenTask(t)} />
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
