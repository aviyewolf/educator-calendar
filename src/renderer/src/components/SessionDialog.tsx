import { useEffect, useMemo, useState } from 'react'
import { CalendarCog, FolderOpen, History, Trash2 } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useDataVersion, useLoad, useNavigate, useOpenDialog } from '@/lib/data'
import { addDays, formatGregorian, fromISO, isValidTime, todayISO, WEEKDAYS_HE } from '@shared/dates'
import { formatHebrew } from '@shared/hebrew'
import type { CalendarEvent, ISODate, SessionNote, SessionStatus } from '@shared/types'
import { DatePicker } from './DatePicker'
import { StudentSelect } from './StudentSelect'
import { Button, ConfirmDialog, ErrorNote, Field, Modal, Segmented } from './ui'

/**
 * Write or edit the summary of a session with a student. Opened for a calendar
 * occurrence (event + date), for an existing summary, or blank for a session
 * that wasn't in the calendar.
 */
export function SessionDialog({
  event,
  date,
  note: initialNote,
  studentId: initialStudentId,
  onClose
}: {
  event?: CalendarEvent
  date?: ISODate
  note?: SessionNote
  studentId?: number
  onClose: () => void
}) {
  const { bump } = useDataVersion()
  const navigate = useNavigate()
  const openDialog = useOpenDialog()
  const fromCalendar = !!event && !!date
  const [studentId, setStudentId] = useState<number | null>(
    initialNote?.studentId ?? event?.studentId ?? initialStudentId ?? null
  )
  const students = useLoad(() => api.students.list(), [])
  const history = useLoad(
    () => (studentId ? api.sessions.listForStudent(studentId) : Promise.resolve([] as SessionNote[])),
    [studentId]
  )

  // For a calendar occurrence, look up an existing summary so we edit rather than duplicate it.
  const existing = useMemo(() => {
    if (initialNote) return initialNote
    if (!fromCalendar) return undefined
    return history.data?.find((n) => n.eventId === event!.id && n.date === date)
  }, [initialNote, fromCalendar, history.data, event, date])

  const [day, setDay] = useState<ISODate>(initialNote?.date ?? date ?? todayISO())
  const [time, setTime] = useState(initialNote?.startTime ?? event?.startTime ?? '')
  const [status, setStatus] = useState<SessionStatus>(initialNote?.status ?? 'held')
  const [summary, setSummary] = useState(initialNote?.summary ?? '')
  const [nextStep, setNextStep] = useState(initialNote?.nextStep ?? '')
  // Offer a follow-up task after every session. Its text starts as the "next step" until edited.
  const [makeTask, setMakeTask] = useState(false)
  const [taskTitle, setTaskTitle] = useState('')
  const [taskTitleEdited, setTaskTitleEdited] = useState(false)
  const [taskDue, setTaskDue] = useState<ISODate | null>(addDays(todayISO(), 7))
  const effectiveTaskTitle = taskTitleEdited ? taskTitle : taskTitle || nextStep
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [loadedExisting, setLoadedExisting] = useState(!!initialNote)

  // Fill the form once an existing summary for this occurrence has been found.
  useEffect(() => {
    if (existing && !loadedExisting) {
      setStatus(existing.status)
      setSummary(existing.summary)
      setNextStep(existing.nextStep)
      setLoadedExisting(true)
    }
  }, [existing, loadedExisting])

  const student = students.data?.find((s) => s.id === studentId)
  const previous = history.data?.find((n) => n.id !== existing?.id && n.date < day && n.status === 'held')

  const save = async () => {
    if (!studentId) return
    setSaving(true)
    setError(null)
    try {
      const input = {
        studentId,
        eventId: fromCalendar ? event!.id : (existing?.eventId ?? null),
        date: fromCalendar ? date! : day,
        startTime: isValidTime(time) ? time : null,
        status,
        summary,
        nextStep
      }
      if (existing) await api.sessions.update(existing.id, input)
      else await api.sessions.create(input)
      if (makeTask && effectiveTaskTitle.trim() && student) {
        await api.tasks.create({ title: `${student.name}: ${effectiveTaskTitle.trim()}`, notes: '', dueDate: taskDue, studentId })
      }
      bump()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!existing) return
    try {
      await api.sessions.remove(existing.id)
      bump()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setConfirmDelete(false)
    }
  }

  const shownDate = fromCalendar ? date! : day
  const title = existing ? 'סיכום פגישה' : 'סיכום פגישה חדש'

  return (
    <>
      <Modal
        title={title}
        onClose={onClose}
        width="max-w-2xl"
        footer={
          <>
            <Button variant="primary" onClick={save} disabled={saving || !studentId || (fromCalendar && history.data === undefined) || (makeTask && !effectiveTaskTitle.trim())}>
              שמירה
            </Button>
            <Button variant="ghost" onClick={onClose}>
              ביטול
            </Button>
            {existing && (
              <Button variant="danger" className="ms-auto" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" />
                מחיקת הסיכום
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          {/* Who and when */}
          {fromCalendar ? (
            <div className="flex items-start gap-3 rounded-2xl bg-leaf-50 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-lg font-bold text-leaf-800">{student?.name ?? event!.title}</div>
                <div className="text-ink/80">
                  יום {WEEKDAYS_HE[fromISO(shownDate).getDay()]}, {formatHebrew(shownDate)} · {formatGregorian(shownDate)}
                  {event!.startTime && !event!.allDay && ` · ${event!.startTime}`}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                {studentId && (
                  <button
                    type="button"
                    className="flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"
                    onClick={() => {
                      onClose()
                      navigate('students', studentId)
                    }}
                  >
                    <FolderOpen className="size-4" />
                    תיק התלמיד
                  </button>
                )}
                <button
                  type="button"
                  className="flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"
                  onClick={() => openDialog({ type: 'event', event, occurrenceDate: date })}
                >
                  <CalendarCog className="size-4" />
                  פרטי הפגישה ביומן
                </button>
              </div>
            </div>
          ) : (
            <>
              <div>
                <span className="label">תלמיד</span>
                <StudentSelect value={studentId} onChange={setStudentId} />
              </div>
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <Field label="תאריך הפגישה">
                    <DatePicker value={day} onChange={(d) => d && setDay(d)} />
                  </Field>
                </div>
                <Field label="שעה (לא חובה)">
                  <input type="time" className="field w-36" value={time} onChange={(e) => setTime(e.target.value)} />
                </Field>
              </div>
            </>
          )}

          <div>
            <span className="label">האם הפגישה התקיימה?</span>
            <Segmented
              value={status}
              onChange={setStatus}
              options={[
                { value: 'held', label: 'התקיימה' },
                { value: 'missed', label: 'לא התקיימה' }
              ]}
            />
          </div>

          <Field label={status === 'held' ? 'מה היה בפגישה?' : 'סיבה (לא חובה)'}>
            <textarea
              className="field min-h-36 resize-y leading-relaxed"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder={status === 'held' ? 'כמה מילים על הפגישה…' : 'למשל: התלמיד היה חולה'}
              maxLength={20000}
              autoFocus
            />
          </Field>

          {status === 'held' && (
            <div className="space-y-2">
              <Field label="צעד הבא (לא חובה)">
                <input
                  className="field"
                  value={nextStep}
                  onChange={(e) => setNextStep(e.target.value)}
                  placeholder="למשל: לדבר עם המחנכת"
                  maxLength={2000}
                />
              </Field>
            </div>
          )}

          {/* After every session: offer to add a follow-up task. */}
          <div className="space-y-3 rounded-2xl border border-brand-200 bg-brand-50/60 p-4">
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" className="size-5 accent-brand-600" checked={makeTask} onChange={(e) => setMakeTask(e.target.checked)} />
              להוסיף משימה חדשה בעקבות הפגישה
            </label>
            {makeTask && (
              <div className="grid gap-3 sm:grid-cols-[1fr_17rem]">
                <Field label="מה צריך לעשות?">
                  <input
                    className="field"
                    value={effectiveTaskTitle}
                    onChange={(e) => {
                      setTaskTitle(e.target.value)
                      setTaskTitleEdited(true)
                    }}
                    placeholder="למשל: להתקשר להורים"
                    maxLength={280}
                  />
                </Field>
                <Field label="עד מתי?">
                  <DatePicker value={taskDue} onChange={setTaskDue} allowClear placeholder="ללא תאריך" />
                </Field>
              </div>
            )}
          </div>

          {previous && (
            <details className="rounded-xl border border-line px-4 py-2.5">
              <summary className="flex cursor-pointer items-center gap-2 font-semibold text-brand-800">
                <History className="size-4" />
                הפגישה הקודמת · {formatHebrew(previous.date, false)} ({formatGregorian(previous.date, false)})
              </summary>
              <p className="mt-2 whitespace-pre-line text-ink/80">{previous.summary || '—'}</p>
              {previous.nextStep && (
                <p className="mt-1 text-sm">
                  <span className="font-semibold">צעד הבא: </span>
                  {previous.nextStep}
                </p>
              )}
            </details>
          )}

          <ErrorNote message={error} />
        </div>
      </Modal>
      {confirmDelete && existing && (
        <ConfirmDialog
          title="מחיקת סיכום"
          message="למחוק את הסיכום של הפגישה הזו? אי אפשר לשחזר אותו."
          actions={[{ label: 'מחיקה', variant: 'danger', onClick: () => void remove() }]}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </>
  )
}
