import { useMemo, useState } from 'react'
import { CalendarPlus, MapPin, PenLine, Plus, Sparkles, Phone } from 'lucide-react'
import { KindTag } from '@/components/eventKinds'
import { api, errorMessage } from '@/lib/api'
import { useDataVersion, useLoad, useNavigate, useNow, useOpenDialog } from '@/lib/data'
import { usePendingSessions } from '@/lib/pending'
import { FIXED_ICONS, STATUS_LABELS, StatusMark } from '@/components/items'
import { TaskRow } from '@/components/TaskRow'
import { Button, ErrorNote } from '@/components/ui'
import { addDays, diffDays, formatGregorian, fromISO, todayISO, WEEKDAYS_HE } from '@shared/dates'
import { formatHebrew, hebrewMonthName, hebrewNumber, holidaysInRange, toHDate } from '@shared/hebrew'
import { describeYears, fixedDatesInRange } from '@shared/fixedDates'
import { expandEvents, type Occurrence } from '@shared/recurrence'
import { hasEnded, notesByOccurrence, occurrenceStatus } from '@shared/sessions'

function greeting(now: Date): string {
  const h = now.getHours()
  if (h < 5) return 'לילה טוב'
  if (h < 12) return 'בוקר טוב'
  if (h < 17) return 'צהריים טובים'
  return 'ערב טוב'
}

function inDays(n: number): string {
  if (n === 0) return 'היום'
  if (n === 1) return 'מחר'
  if (n === 2) return 'מחרתיים'
  return `בעוד ${n} ימים`
}

const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

/** The start screen: what today holds, what is waiting, and what is coming up. */
export function TodayPage() {
  const openDialog = useOpenDialog()
  const navigate = useNavigate()
  const { bump } = useDataVersion()
  const now = useNow()
  const today = todayISO()
  const tomorrow = addDays(today, 1)
  const horizon = addDays(today, 14)

  const events = useLoad(() => api.events.listInRange(today, tomorrow), [today])
  const sessions = useLoad(() => api.sessions.listInRange(today, today), [today])
  const tasks = useLoad(() => api.tasks.list(), [])
  const fixed = useLoad(() => api.fixedDates.list(), [])
  const students = useLoad(() => api.students.list(), [])
  const pending = usePendingSessions()
  const [quick, setQuick] = useState('')
  const [error, setError] = useState<string | null>(null)

  const hd = toHDate(today)
  const todaysHolidays = holidaysInRange(today, today).get(today) ?? []
  const notes = useMemo(() => notesByOccurrence(sessions.data ?? []), [sessions.data])
  const occurrences = useMemo(() => expandEvents(events.data ?? [], today, tomorrow), [events.data, today, tomorrow])
  const todays = occurrences.filter((o) => o.date === today)
  const tomorrows = occurrences.filter((o) => o.date === tomorrow)
  const dueTasks = (tasks.data ?? []).filter((t) => !t.done && t.dueDate !== null && t.dueDate <= today)
  const upcomingFixed = useMemo(() => fixedDatesInRange(fixed.data ?? [], today, horizon), [fixed.data, today, horizon])
  const upcomingHolidays = useMemo(() => {
    const out: { date: string; title: string }[] = []
    const entries = [...holidaysInRange(addDays(today, 1), horizon)].sort(([a], [b]) => a.localeCompare(b))
    const seen = new Set<string>()
    for (const [date, list] of entries) {
      for (const h of list) {
        if (!['yomtov', 'majorFast', 'modern', 'minor', 'erev'].includes(h.category)) continue
        // Multi-day holidays ("חנוכה: ב׳ נרות"…) are listed once, by their first day.
        const base = h.title.split(':')[0]
        if (seen.has(base)) continue
        seen.add(base)
        out.push({ date, title: base })
      }
    }
    return out.slice(0, 5)
  }, [today, horizon])
  const nameOf = (id: number | null) => students.data?.find((s) => s.id === id)?.name

  const openOccurrence = (o: Occurrence) =>
    o.event.kind === 'student' && hasEnded(o.event, o.date, now)
      ? openDialog({ type: 'session', event: o.event, date: o.date })
      : openDialog({ type: 'event', event: o.event, occurrenceDate: o.date })

  // Where to draw the "now" line: before the first meeting that hasn't ended.
  const nowIndex = todays.findIndex((o) => !o.event.allDay && !hasEnded(o.event, o.date, now))

  const addTask = async () => {
    if (!quick.trim()) return
    try {
      await api.tasks.create({ title: quick.trim(), notes: '', dueDate: today, studentId: null })
      setQuick('')
      setError(null)
      bump()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <div className="scroll-thin h-full overflow-y-auto p-5">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-end gap-4 rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-700 to-leaf-700 px-6 py-5 text-white shadow-sm">
          <div className="me-auto">
            <div className="text-lg text-brand-100">{greeting(now)}!</div>
            <h1 className="text-[2.4rem] leading-tight font-extrabold">
              יום {WEEKDAYS_HE[fromISO(today).getDay()]}, {hebrewNumber(hd.getDate())} {hebrewMonthName(hd.getMonth(), hd.getFullYear())}
            </h1>
            <div className="text-brand-100">
              {hebrewNumber(hd.getFullYear())} · {formatGregorian(today)}
            </div>
            {todaysHolidays.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {todaysHolidays.map((h) => (
                  <span key={h.title} className="rounded-lg bg-white/15 px-2.5 py-0.5 font-semibold">
                    {h.title}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" className="border-0" onClick={() => openDialog({ type: 'event', date: today })}>
              <CalendarPlus className="size-5" />
              קביעה חדשה
            </Button>
          </div>
        </header>

        <ErrorNote message={error ?? events.error ?? tasks.error} />

        <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
          {/* Today's meetings */}
          <section className="space-y-4">
            <div className="rounded-3xl border border-line bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-xl font-bold text-brand-900">מה יש היום</h2>
              {events.data && todays.length === 0 && (
                <div className="flex flex-col items-center gap-2 py-8 text-center text-muted">
                  <Sparkles className="size-8 text-brand-300" />
                  <div className="text-lg font-semibold">אין כלום ביומן היום</div>
                </div>
              )}
              <ol className="space-y-2">
                {todays.map((o, i) => {
                  const status = occurrenceStatus(o, notes, now)
                  const ended = !o.event.allDay && hasEnded(o.event, o.date, now)
                  return (
                    <li key={o.key}>
                      {i === nowIndex && (
                        <div className="my-2 flex items-center gap-2 text-sm font-bold text-leaf-700">
                          <span className="size-2.5 rounded-full bg-leaf-500" />
                          עכשיו {clock(now)}
                          <span className="h-px flex-1 bg-leaf-300" />
                        </div>
                      )}
                      <div
                        className={`flex items-center gap-4 rounded-2xl border p-3 transition ${
                          status === 'pending'
                            ? 'border-amber-300 bg-amber-50/70'
                            : ended
                              ? 'border-line bg-canvas/60'
                              : 'border-line hover:border-brand-300'
                        }`}
                      >
                        <button type="button" onClick={() => openOccurrence(o)} className="flex min-w-0 flex-1 items-center gap-4 text-start">
                          <div className={`w-16 shrink-0 text-center ${ended ? 'opacity-60' : ''}`}>
                            {o.event.allDay ? (
                              <span className="text-sm font-bold text-brand-700">כל היום</span>
                            ) : (
                              <>
                                <div className="text-lg font-bold text-brand-700 tabular-nums">{o.event.startTime}</div>
                                {o.event.endTime && <div className="text-sm text-muted tabular-nums">{o.event.endTime}</div>}
                              </>
                            )}
                          </div>
                          <div className="min-w-0 flex-1 border-s border-line ps-4">
                            <div className={`flex items-center gap-1.5 text-lg font-semibold ${ended && status !== 'pending' ? 'text-muted' : ''}`}>
                              <span className="truncate">{o.event.title}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
                              <KindTag ev={o.event} />
                              {o.event.location && (
                                <span className="flex items-center gap-1">
                                  {o.event.kind === 'phone' ? <Phone className="size-3.5" /> : <MapPin className="size-3.5" />}
                                  {o.event.location}
                                </span>
                              )}
                              {status && status !== 'upcoming' && (
                                <span className={`flex items-center gap-1 font-semibold ${status === 'pending' ? 'text-amber-700' : ''}`}>
                                  <StatusMark status={status} size="md" />
                                  {STATUS_LABELS[status]}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                        {status === 'pending' && (
                          <Button variant="primary" onClick={() => openDialog({ type: 'session', event: o.event, date: o.date })}>
                            <PenLine className="size-4" />
                            סיכום
                          </Button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ol>
            </div>

            <div className="rounded-3xl border border-line bg-white/70 px-5 py-4">
              <h2 className="font-bold text-brand-900">מחר, יום {WEEKDAYS_HE[fromISO(tomorrow).getDay()]} {formatHebrew(tomorrow, false)}</h2>
              {tomorrows.length === 0 ? (
                <p className="text-muted">אין כלום ביומן.</p>
              ) : (
                <ul className="mt-1 space-y-0.5">
                  {tomorrows.map((o) => (
                    <li key={o.key} className="flex gap-3">
                      <span className="w-14 shrink-0 font-semibold text-brand-700 tabular-nums">{o.event.allDay ? 'כל היום' : o.event.startTime}</span>
                      <span className="truncate">{o.event.title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Side column */}
          <aside className="space-y-4">
            {pending.length > 0 && (
              <section className="rounded-3xl border border-amber-300 bg-amber-50 p-4">
                <h2 className="mb-2 flex items-center gap-1.5 font-bold text-amber-900">
                  <PenLine className="size-4" />
                  ממתינות לסיכום ({pending.length})
                </h2>
                <div className="space-y-1">
                  {pending.slice(0, 6).map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => openDialog({ type: 'session', event: p.event, date: p.date })}
                      className="flex w-full items-center gap-2 rounded-xl bg-white/70 px-3 py-2 text-start hover:bg-white"
                    >
                      <span className="min-w-0 flex-1 truncate font-semibold">{nameOf(p.event.studentId) ?? p.event.title}</span>
                      <span className="shrink-0 text-sm text-amber-800">{p.date === today ? 'היום' : formatHebrew(p.date, false)}</span>
                    </button>
                  ))}
                  {pending.length > 6 && (
                    <button type="button" onClick={() => navigate('students')} className="w-full py-1 text-sm font-semibold text-amber-800 hover:underline">
                      ועוד {pending.length - 6}…
                    </button>
                  )}
                </div>
              </section>
            )}

            <section className="rounded-3xl border border-line bg-white p-4 shadow-sm">
              <h2 className="mb-1 font-bold text-brand-900">משימות</h2>
              {tasks.data && dueTasks.length === 0 && <p className="px-1 text-muted">אין משימות להיום.</p>}
              {dueTasks.map((t) => (
                <TaskRow key={t.id} task={t} showDate={t.dueDate !== today} onOpen={() => openDialog({ type: 'task', task: t })} />
              ))}
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void addTask()
                }}
              >
                <input className="field flex-1 py-2" placeholder="משימה להיום…" value={quick} onChange={(e) => setQuick(e.target.value)} maxLength={300} />
                <button type="submit" disabled={!quick.trim()} aria-label="הוספת משימה" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white disabled:opacity-40">
                  <Plus className="size-5" />
                </button>
              </form>
            </section>

            {(upcomingFixed.length > 0 || upcomingHolidays.length > 0) && (
              <section className="rounded-3xl border border-line bg-white p-4 shadow-sm">
                <h2 className="mb-2 font-bold text-brand-900">בשבועיים הקרובים</h2>
                <ul className="space-y-2">
                  {upcomingFixed.map((f) => {
                    const Icon = FIXED_ICONS[f.fixed.kind]
                    const years = describeYears(f.fixed.kind, f.years)
                    return (
                      <li key={f.key}>
                        <button type="button" onClick={() => openDialog({ type: 'fixed', fixed: f.fixed })} className="flex w-full items-center gap-3 text-start">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                            <Icon className="size-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{f.fixed.title}</span>
                            <span className="block text-sm text-muted">
                              {inDays(diffDays(today, f.date))} · {formatHebrew(f.date, false)}
                              {years && ` · ${years}`}
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                  {upcomingHolidays.map((h) => (
                    <li key={h.date + h.title} className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-leaf-600">
                        <Sparkles className="size-5" />
                      </span>
                      <span>
                        <span className="block font-semibold">{h.title}</span>
                        <span className="block text-sm text-muted">
                          {inDays(diffDays(today, h.date))} · יום {WEEKDAYS_HE[fromISO(h.date).getDay()]}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
