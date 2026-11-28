import { useMemo, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  ArrowLeftCircle,
  CalendarPlus,
  CircleCheck,
  CircleSlash,
  NotebookPen,
  Pencil,
  PenLine,
  Search,
  Trash2
} from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useDataVersion, useLoad, useNavigate, useNow, useOpenDialog } from '@/lib/data'
import { usePendingSessions } from '@/lib/pending'
import { formatGregorian, fromISO, WEEKDAYS_HE } from '@shared/dates'
import { formatHebrew } from '@shared/hebrew'
import { nextOccurrence } from '@shared/sessions'
import type { SessionNote } from '@shared/types'
import { TaskRow } from './TaskRow'
import { Button, ConfirmDialog, ErrorNote } from './ui'

function DateBlock({ date, time }: { date: string; time: string | null }) {
  return (
    <div className="w-28 shrink-0 text-center">
      <div className="text-lg leading-tight font-bold text-brand-900">{formatHebrew(date, false)}</div>
      <div className="text-sm text-muted">{formatGregorian(date)}</div>
      <div className="text-sm text-muted">
        יום {WEEKDAYS_HE[fromISO(date).getDay()]}
        {time && ` · ${time}`}
      </div>
    </div>
  )
}

/** One student's file: details, open follow-ups and the full chronological record of sessions. */
export function StudentFile({ studentId }: { studentId: number }) {
  const { bump } = useDataVersion()
  const navigate = useNavigate()
  const openDialog = useOpenDialog()
  const now = useNow()
  const students = useLoad(() => api.students.list(), [])
  const notes = useLoad(() => api.sessions.listForStudent(studentId), [studentId])
  const events = useLoad(() => api.events.listForStudent(studentId), [studentId])
  const tasks = useLoad(() => api.tasks.list(), [])
  const allPending = usePendingSessions()
  const [query, setQuery] = useState('')
  const [confirm, setConfirm] = useState<'delete' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const student = students.data?.find((s) => s.id === studentId)
  const pending = allPending.filter((p) => p.event.studentId === studentId)
  const next = useMemo(() => nextOccurrence(events.data ?? [], now), [events.data, now])
  const openTasks = (tasks.data ?? []).filter((t) => t.studentId === studentId && !t.done)

  const all = notes.data ?? []
  const held = all.filter((n) => n.status === 'held')
  const missed = all.filter((n) => n.status === 'missed')
  const first = all.length ? all[all.length - 1] : null
  const q = query.trim()
  const shown = q ? all.filter((n) => n.summary.includes(q) || n.nextStep.includes(q)) : all

  if (!student) return null

  const setArchived = async (archived: boolean) => {
    try {
      await api.students.setArchived(student.id, archived)
      bump()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const remove = async () => {
    try {
      await api.students.remove(student.id)
      setConfirm(null)
      bump()
      navigate('students')
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const openNote = (n: SessionNote) => openDialog({ type: 'session', note: n })

  return (
    <div className="scroll-thin h-full overflow-y-auto pe-1">
      <div className="space-y-4">
        {/* Header */}
        <section className="rounded-3xl bg-gradient-to-bl from-leaf-600 to-brand-800 p-5 text-white shadow-sm">
          <div className="flex flex-wrap items-start gap-3">
            <div className="me-auto">
              <div className="flex items-center gap-2">
                <h2 className="text-[2rem] leading-tight font-extrabold">{student.name}</h2>
                {student.archived && <span className="rounded-lg bg-white/20 px-2 py-0.5 text-sm font-semibold">בארכיון</span>}
              </div>
              <div className="text-brand-100">
                {student.className && `כיתה ${student.className} · `}
                {first ? `בליווי מאז ${formatHebrew(first.date)} (${formatGregorian(first.date)})` : 'עוד אין פגישות מסוכמות'}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" className="border-0" onClick={() => openDialog({ type: 'event', studentId: student.id })}>
                <CalendarPlus className="size-5" />
                קביעת פגישה
              </Button>
              <Button variant="secondary" className="border-0" onClick={() => openDialog({ type: 'session', studentId: student.id })}>
                <NotebookPen className="size-5" />
                סיכום פגישה שלא ביומן
              </Button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
            {[
              { label: 'פגישות שהתקיימו', value: String(held.length) },
              { label: 'לא התקיימו', value: String(missed.length) },
              { label: 'ממתינות לסיכום', value: String(pending.length) },
              {
                label: 'הפגישה הבאה',
                value: next ? `${formatHebrew(next.date, false)}${next.event.startTime && !next.event.allDay ? ` · ${next.event.startTime}` : ''}` : '—'
              }
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-white/12 px-3 py-2">
                <div className="text-sm text-brand-100">{s.label}</div>
                <div className="text-xl font-bold">{s.value}</div>
              </div>
            ))}
          </div>
        </section>

        <ErrorNote message={error ?? notes.error ?? events.error} />

        <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
          {/* Timeline */}
          <section className="order-2 space-y-3 xl:order-1">
            <div className="flex items-center gap-3">
              <h3 className="me-auto text-xl font-bold text-brand-900">רצף הפגישות</h3>
              {all.length > 3 && (
                <div className="relative w-64">
                  <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <input className="field bg-white py-2 ps-9 text-sm" placeholder="חיפוש בסיכומים…" value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
              )}
            </div>

            {pending.map((p) => (
              <div key={p.key} className="flex items-center gap-4 rounded-2xl border border-amber-300 bg-amber-50 p-4">
                <DateBlock date={p.date} time={p.event.allDay ? null : p.event.startTime} />
                <div className="flex-1 border-s border-amber-200 ps-4">
                  <div className="flex items-center gap-1.5 font-bold text-amber-900">
                    <PenLine className="size-4" />
                    ממתינה לסיכום
                  </div>
                  <div className="text-sm text-amber-800">הפגישה הסתיימה ועוד לא נכתב עליה סיכום.</div>
                </div>
                <Button variant="primary" onClick={() => openDialog({ type: 'session', event: p.event, date: p.date })}>
                  כתיבת סיכום
                </Button>
              </div>
            ))}

            {notes.data && all.length === 0 && pending.length === 0 && (
              <div className="rounded-2xl border border-line bg-white p-8 text-center text-muted">
                עוד אין סיכומים. אחרי כל פגישה עם {student.name} אפשר לכתוב כאן כמה מילים.
              </div>
            )}
            {q && shown.length === 0 && <div className="rounded-2xl border border-line bg-white p-6 text-center text-muted">לא נמצאו סיכומים עם “{q}”</div>}

            <ol className="space-y-3">
              {shown.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => openNote(n)}
                    className={`flex w-full gap-4 rounded-2xl border p-4 text-start transition hover:border-brand-300 ${
                      n.status === 'missed' ? 'border-line bg-slate-50' : 'border-line bg-white shadow-sm'
                    }`}
                  >
                    <DateBlock date={n.date} time={n.startTime} />
                    <div className="min-w-0 flex-1 border-s border-line ps-4">
                      <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
                        {n.status === 'held' ? (
                          <>
                            <CircleCheck className="size-4 text-leaf-600" />
                            <span className="text-leaf-700">התקיימה</span>
                          </>
                        ) : (
                          <>
                            <CircleSlash className="size-4 text-slate-500" />
                            <span className="text-slate-600">לא התקיימה</span>
                          </>
                        )}
                        {n.eventId === null && <span className="text-muted">· לא מהיומן</span>}
                      </div>
                      {n.summary ? (
                        <p className="leading-relaxed whitespace-pre-line text-ink">{n.summary}</p>
                      ) : (
                        <p className="text-muted">אין טקסט</p>
                      )}
                      {n.nextStep && (
                        <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-brand-50 px-3 py-1.5 text-brand-900">
                          <ArrowLeftCircle className="mt-0.5 size-4 shrink-0" />
                          <span>
                            <span className="font-semibold">צעד הבא: </span>
                            {n.nextStep}
                          </span>
                        </p>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ol>
          </section>

          {/* Side column */}
          <aside className="order-1 space-y-4 xl:order-2">
            <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
              <div className="mb-1 flex items-center">
                <h3 className="me-auto font-bold text-brand-900">רקע</h3>
                <button
                  type="button"
                  onClick={() => openDialog({ type: 'student', student })}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-brand-700 hover:bg-brand-50"
                >
                  <Pencil className="size-3.5" />
                  עריכה
                </button>
              </div>
              <p className="whitespace-pre-line text-ink/80">{student.notes || 'אין פרטי רקע.'}</p>
            </section>

            <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
              <h3 className="mb-1 font-bold text-brand-900">משימות פתוחות</h3>
              {openTasks.length === 0 ? (
                <p className="text-muted">אין משימות פתוחות.</p>
              ) : (
                openTasks.map((t) => <TaskRow key={t.id} task={t} compact showDate onOpen={() => openDialog({ type: 'task', task: t })} />)
              )}
            </section>

            <section className="space-y-2 rounded-2xl border border-line bg-white p-4 shadow-sm">
              {student.archived ? (
                <Button className="w-full" onClick={() => setArchived(false)}>
                  <ArchiveRestore className="size-4" />
                  החזרה מהארכיון
                </Button>
              ) : (
                <Button className="w-full" onClick={() => setArchived(true)}>
                  <Archive className="size-4" />
                  העברה לארכיון
                </Button>
              )}
              <Button variant="danger" className="w-full" onClick={() => setConfirm('delete')}>
                <Trash2 className="size-4" />
                מחיקת התלמיד
              </Button>
            </section>
          </aside>
        </div>
      </div>

      {confirm === 'delete' && (
        <ConfirmDialog
          title="מחיקת תלמיד"
          message={
            <>
              <p>
                פעולה זו תמחק <b>לצמיתות</b> את {student.name}, את כל הסיכומים ({all.length}) ואת כל הפגישות שלו ביומן.
              </p>
              <p className="mt-2 font-semibold text-red-700">אי אפשר לשחזר את המידע.</p>
              <p className="mt-2 text-muted">אם התלמיד סיים, אפשר במקום זה להעביר אותו לארכיון.</p>
            </>
          }
          actions={[
            { label: 'מחיקה לצמיתות', variant: 'danger', onClick: () => void remove() },
            ...(student.archived ? [] : [{ label: 'העברה לארכיון', onClick: () => { setConfirm(null); void setArchived(true) } }])
          ]}
          onClose={() => setConfirm(null)}
        />
      )}
    </div>
  )
}
