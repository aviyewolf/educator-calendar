import { CalendarPlus, ListPlus, MapPin, PenLine, Repeat, Phone } from 'lucide-react'
import { KindTag } from './eventKinds'
import { formatGregorian, fromISO, WEEKDAYS_HE } from '@shared/dates'
import { hebrewMonthName, hebrewNumber, toHDate } from '@shared/hebrew'
import type { FixedOccurrence } from '@shared/fixedDates'
import { describeRecurrence, type Occurrence } from '@shared/recurrence'
import { occurrenceKey } from '@shared/sessions'
import type { ISODate, Task } from '@shared/types'
import { FixedChip, STATUS_LABELS, StatusMark } from './items'
import type { DayData } from './MonthGrid'
import { TaskRow } from './TaskRow'
import { Button } from './ui'

export function DayPanel({
  date,
  data,
  onNewEvent,
  onNewTask,
  onOpenEvent,
  onSummarize,
  onOpenFixed,
  onOpenTask
}: {
  date: ISODate
  data: DayData
  onNewEvent: () => void
  onNewTask: () => void
  onOpenEvent: (o: Occurrence) => void
  onSummarize: (o: Occurrence) => void
  onOpenFixed: (o: FixedOccurrence) => void
  onOpenTask: (t: Task) => void
}) {
  const hd = toHDate(date)
  const holidays = data.holidays.get(date) ?? []
  const events = data.events.get(date) ?? []
  const fixed = data.fixed.get(date) ?? []
  const tasks = data.tasks.get(date) ?? []
  const empty = !events.length && !fixed.length && !tasks.length

  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-sm min-[1700px]:w-[340px]">
      <div className="bg-gradient-to-bl from-brand-600 to-brand-800 px-5 pt-4 pb-5 text-white">
        <div className="text-brand-100">יום {WEEKDAYS_HE[fromISO(date).getDay()]}</div>
        <div className="text-[2rem] leading-tight font-extrabold">
          {hebrewNumber(hd.getDate())} {hebrewMonthName(hd.getMonth(), hd.getFullYear())}
        </div>
        <div className="text-brand-100">
          {hebrewNumber(hd.getFullYear())} · {formatGregorian(date)}
        </div>
        {holidays.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {holidays.map((h) => (
              <span key={h.title} className="rounded-lg bg-white/15 px-2 py-0.5 text-sm font-semibold">
                {h.title}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex gap-2 border-b border-line p-3">
        <Button variant="primary" className="flex-1" onClick={onNewEvent}>
          <CalendarPlus className="size-5" />
          קביעה
        </Button>
        <Button className="flex-1" onClick={onNewTask}>
          <ListPlus className="size-5" />
          משימה
        </Button>
      </div>

      <div className="scroll-thin flex-1 space-y-5 overflow-y-auto p-4">
        {empty && (
          <div className="py-8 text-center text-muted">
            <div className="text-lg font-semibold">אין אירועים ביום הזה</div>
            <div className="mt-1 text-sm">לחיצה כפולה על יום בלוח מוסיפה פגישה</div>
          </div>
        )}

        {fixed.length > 0 && (
          <section className="space-y-1.5">
            <h3 className="text-sm font-bold text-muted">תאריכים קבועים</h3>
            {fixed.map((f) => (
              <FixedChip key={f.key} occ={f} onClick={() => onOpenFixed(f)} />
            ))}
          </section>
        )}

        {events.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-muted">ביומן</h3>
            {events.map((o) => {
              const status = data.status(o)
              const note = data.notes.get(occurrenceKey(o.event.id, o.date))
              return (
                <div
                  key={o.key}
                  className={`rounded-2xl border p-3 transition ${
                    status === 'pending' ? 'border-amber-300 bg-amber-50/60' : 'border-line hover:border-brand-300'
                  }`}
                >
                  <button type="button" onClick={() => onOpenEvent(o)} className="flex w-full gap-3 text-start">
                    <div className="w-14 shrink-0 text-center">
                      {o.event.allDay ? (
                        <span className="text-sm font-bold text-brand-700">כל היום</span>
                      ) : (
                        <>
                          <div className="font-bold text-brand-700 tabular-nums">{o.event.startTime}</div>
                          {o.event.endTime && <div className="text-sm text-muted tabular-nums">{o.event.endTime}</div>}
                        </>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 border-s border-line ps-3">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <span className="min-w-0">{o.event.title}</span>
                      </div>
                      <KindTag ev={o.event} />
                      {o.event.location && (
                        <div className="flex items-center gap-1 text-sm text-muted">
                          {o.event.kind === 'phone' ? <Phone className="size-3.5" /> : <MapPin className="size-3.5" />}
                          {o.event.location}
                        </div>
                      )}
                      {o.event.recurrence && (
                        <div className="flex items-center gap-1 text-sm text-muted">
                          <Repeat className="size-3.5" />
                          {describeRecurrence(o.event)}
                        </div>
                      )}
                      {status && status !== 'upcoming' && (
                        <div className="mt-1 flex items-center gap-1 text-sm font-semibold">
                          <StatusMark status={status} size="md" />
                          <span className={status === 'pending' ? 'text-amber-700' : 'text-muted'}>{STATUS_LABELS[status]}</span>
                        </div>
                      )}
                      {note?.summary && <p className="mt-1 line-clamp-3 text-sm whitespace-pre-line text-ink/80">{note.summary}</p>}
                    </div>
                  </button>
                  {status === 'pending' && (
                    <Button variant="primary" className="mt-2.5 w-full py-2" onClick={() => onSummarize(o)}>
                      <PenLine className="size-4" />
                      כתיבת סיכום
                    </Button>
                  )}
                </div>
              )
            })}
          </section>
        )}

        {tasks.length > 0 && (
          <section>
            <h3 className="mb-1 text-sm font-bold text-muted">משימות ליום הזה</h3>
            {tasks.map((t) => (
              <TaskRow key={t.id} task={t} onOpen={() => onOpenTask(t)} />
            ))}
          </section>
        )}
      </div>
    </aside>
  )
}
