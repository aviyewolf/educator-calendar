import { useState } from 'react'
import { FolderOpen, Trash2 } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useDataVersion, useLoad, useNavigate } from '@/lib/data'
import { formatGregorian, todayISO } from '@shared/dates'
import { formatHebrew } from '@shared/hebrew'
import type { CalendarEvent, EventInput, EventKind, ISODate, Recurrence } from '@shared/types'
import { DatePicker } from './DatePicker'
import { StudentSelect } from './StudentSelect'
import { Button, ConfirmDialog, ErrorNote, Field, Modal, Segmented } from './ui'

type Repeat = 'none' | 'weekly' | 'biweekly' | 'monthly'

function repeatOf(r: Recurrence | null): Repeat {
  if (!r) return 'none'
  if (r.freq === 'monthly') return 'monthly'
  return r.interval === 2 ? 'biweekly' : 'weekly'
}

function recurrenceOf(repeat: Repeat, until: ISODate | null): Recurrence | null {
  switch (repeat) {
    case 'weekly':
      return { freq: 'weekly', interval: 1, until }
    case 'biweekly':
      return { freq: 'weekly', interval: 2, until }
    case 'monthly':
      return { freq: 'monthly', interval: 1, until }
    default:
      return null
  }
}

function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number)
  const total = Math.min(23 * 60 + 59, h * 60 + m + minutes)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

function minutesBetween(a: string, b: string): number {
  const [ah, am] = a.split(':').map(Number)
  const [bh, bm] = b.split(':').map(Number)
  return bh * 60 + bm - (ah * 60 + am)
}

export function EventDialog({
  event,
  date,
  occurrenceDate,
  studentId: initialStudentId,
  onClose
}: {
  event?: CalendarEvent
  date?: ISODate
  occurrenceDate?: ISODate
  studentId?: number
  onClose: () => void
}) {
  const { bump } = useDataVersion()
  const navigate = useNavigate()
  const students = useLoad(() => api.students.list(), [])
  const [kind, setKind] = useState<EventKind>(event?.kind ?? (initialStudentId ? 'student' : 'meeting'))
  const [studentId, setStudentId] = useState<number | null>(event?.studentId ?? initialStudentId ?? null)
  const [title, setTitle] = useState(event?.title ?? '')
  const [day, setDay] = useState<ISODate>(event?.date ?? date ?? todayISO())
  const [allDay, setAllDay] = useState(event?.allDay ?? false)
  const [start, setStart] = useState(event?.startTime ?? '10:00')
  const [end, setEnd] = useState(event?.endTime ?? '10:45')
  const [location, setLocation] = useState(event?.location ?? '')
  const [notes, setNotes] = useState(event?.notes ?? '')
  const [repeat, setRepeat] = useState<Repeat>(repeatOf(event?.recurrence ?? null))
  const [until, setUntil] = useState<ISODate | null>(event?.recurrence?.until ?? null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const isSeries = !!event?.recurrence
  const student = students.data?.find((s) => s.id === studentId)
  const defaultTitle = kind === 'student' && student ? `פגישה עם ${student.name}` : ''
  const canSave = !saving && (title.trim() !== '' || defaultTitle !== '') && (kind === 'meeting' || studentId !== null)

  const changeStart = (v: string) => {
    // Keep the same meeting length when the start time moves.
    const length = start && end ? minutesBetween(start, end) : 45
    setStart(v)
    if (v) setEnd(addMinutes(v, length > 0 ? length : 45))
  }

  const save = async () => {
    const input: EventInput = {
      title: title.trim() || defaultTitle,
      kind,
      studentId: kind === 'student' ? studentId : null,
      date: day,
      allDay,
      startTime: allDay ? null : start,
      endTime: allDay ? null : end || null,
      location,
      notes,
      recurrence: recurrenceOf(repeat, until),
      exdates: event?.exdates ?? []
    }
    setSaving(true)
    setError(null)
    try {
      if (event) await api.events.update(event.id, input)
      else await api.events.create(input)
      bump()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  const remove = async (onlyThis: boolean) => {
    if (!event) return
    try {
      if (onlyThis && occurrenceDate) await api.events.skipOccurrence(event.id, occurrenceDate)
      else await api.events.remove(event.id)
      bump()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setConfirmDelete(false)
    }
  }

  return (
    <>
      <Modal
        title={event ? 'עריכת פגישה' : 'פגישה חדשה'}
        onClose={onClose}
        footer={
          <>
            <Button variant="primary" onClick={save} disabled={!canSave}>
              שמירה
            </Button>
            <Button variant="ghost" onClick={onClose}>
              ביטול
            </Button>
            {event && (
              <Button variant="danger" className="ms-auto" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" />
                מחיקה
              </Button>
            )}
          </>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: 'meeting', label: 'פגישה רגילה' },
              { value: 'student', label: 'פגישה עם תלמיד' }
            ]}
          />

          {kind === 'student' && (
            <div>
              <span className="label">תלמיד</span>
              <StudentSelect value={studentId} onChange={setStudentId} />
              {event && studentId && (
                <button
                  type="button"
                  className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
                  onClick={() => {
                    onClose()
                    navigate('students', studentId)
                  }}
                >
                  <FolderOpen className="size-4" />
                  פתיחת תיק התלמיד
                </button>
              )}
            </div>
          )}

          <Field label={kind === 'student' ? 'נושא (לא חובה)' : 'נושא הפגישה'}>
            <input
              className="field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={defaultTitle || 'למשל: ישיבת צוות'}
              maxLength={200}
            />
          </Field>

          {isSeries && occurrenceDate && occurrenceDate !== event?.date && (
            <div className="rounded-xl bg-brand-50 px-4 py-2.5 text-sm text-brand-900">
              זו פגישה שחוזרת על עצמה. שינויים כאן יחולו על כל הסדרה. התאריך למטה הוא תאריך הפגישה הראשונה.
            </div>
          )}

          <Field label={isSeries ? 'תאריך הפגישה הראשונה' : 'תאריך'}>
            <DatePicker value={day} onChange={(d) => d && setDay(d)} />
          </Field>

          <div className="flex items-end gap-3">
            <label className="flex h-12 items-center gap-2 font-semibold text-ink">
              <input type="checkbox" className="size-5 accent-brand-600" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
              כל היום
            </label>
            {!allDay && (
              <>
                <Field label="משעה">
                  <input type="time" className="field w-36" value={start} onChange={(e) => changeStart(e.target.value)} />
                </Field>
                <Field label="עד שעה">
                  <input type="time" className="field w-36" value={end} onChange={(e) => setEnd(e.target.value)} />
                </Field>
              </>
            )}
          </div>

          <div>
            <span className="label">חזרה</span>
            <Segmented
              value={repeat}
              onChange={setRepeat}
              options={[
                { value: 'none', label: 'פעם אחת' },
                { value: 'weekly', label: 'כל שבוע' },
                { value: 'biweekly', label: 'כל שבועיים' },
                { value: 'monthly', label: 'כל חודש' }
              ]}
            />
          </div>
          {repeat !== 'none' && (
            <Field label="עד תאריך (לא חובה)">
              <DatePicker value={until} onChange={setUntil} allowClear placeholder="ללא תאריך סיום" />
            </Field>
          )}

          <Field label="מיקום">
            <input className="field" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="למשל: חדר 12" maxLength={200} />
          </Field>
          <Field label="הערות">
            <textarea className="field min-h-24 resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={5000} />
          </Field>
          <ErrorNote message={error} />
          <button type="submit" hidden />
        </form>
      </Modal>

      {confirmDelete && event && (
        <ConfirmDialog
          title="מחיקת פגישה"
          message={
            isSeries && occurrenceDate ? (
              <>
                זו פגישה שחוזרת על עצמה. למחוק רק את הפגישה של{' '}
                <b>
                  {formatHebrew(occurrenceDate, false)} ({formatGregorian(occurrenceDate, false)})
                </b>
                , או את כל הסדרה?
              </>
            ) : (
              <>
                למחוק את הפגישה <b>{event.title}</b>?
              </>
            )
          }
          actions={
            isSeries && occurrenceDate
              ? [
                  { label: 'רק את הפגישה הזו', variant: 'primary', onClick: () => void remove(true) },
                  { label: 'את כל הסדרה', variant: 'danger', onClick: () => void remove(false) }
                ]
              : [{ label: 'מחיקה', variant: 'danger', onClick: () => void remove(false) }]
          }
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </>
  )
}
