import { useState } from 'react'
import { AlertTriangle, ArrowRight, FolderOpen, Trash2 } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useDataVersion, useLoad, useNavigate } from '@/lib/data'
import { formatGregorian, fromISO, todayISO, WEEKDAYS_SHORT_HE } from '@shared/dates'
import { formatHebrew } from '@shared/hebrew'
import { conflictWindow, findConflicts, type Conflict } from '@shared/conflicts'
import {
  EVENT_KIND_LABELS,
  EVENT_KINDS,
  type CalendarEvent,
  type EventInput,
  type EventKind,
  type ISODate,
  type Recurrence,
  type RecurrenceFreq
} from '@shared/types'
import { DatePicker } from './DatePicker'
import { KIND_HINTS, KIND_ICONS, KIND_STYLES } from './eventKinds'
import { StudentSelect } from './StudentSelect'
import { Button, ConfirmDialog, ErrorNote, Field, Modal, Segmented } from './ui'

type Repeat = 'none' | 'weekly' | 'custom'

/** What is already scheduled at the same time (up to four, with dates for a recurring draft). */
function ConflictList({ conflicts, withDates }: { conflicts: Conflict[]; withDates: boolean }) {
  return (
    <ul className="space-y-0.5">
      {conflicts.slice(0, 4).map((c) => (
        <li key={`${c.other.id}:${c.date}`}>
          • <b>{c.other.title}</b> ·{' '}
          {c.other.allDay || !c.other.startTime ? (
            'כל היום'
          ) : (
            <bdi dir="ltr">
              {c.other.startTime}
              {c.other.endTime && `–${c.other.endTime}`}
            </bdi>
          )}
          {withDates && ` · ${formatHebrew(c.date, false)} (${formatGregorian(c.date, false)})`}
        </li>
      ))}
      {conflicts.length > 4 && <li>ועוד {conflicts.length - 4}…</li>}
    </ul>
  )
}

const TITLE_PLACEHOLDERS: Record<EventKind, string> = {
  meeting: 'למשל: ישיבת צוות',
  phone: 'למשל: שיחה עם ההורים של דני',
  student: '',
  lesson: 'למשל: מתמטיקה ז׳2',
  committee: 'למשל: ועד הורים',
  event: 'למשל: טקס סיום',
  custom: 'למשל: השתלמות מורים'
}

const FREQ_UNITS: { value: RecurrenceFreq; label: string }[] = [
  { value: 'daily', label: 'ימים' },
  { value: 'weekly', label: 'שבועות' },
  { value: 'monthly', label: 'חודשים' },
  { value: 'yearly', label: 'שנים' }
]

/** "Every week" is the plain weekly case: interval 1 on the weekday of the first date. */
function repeatOf(r: Recurrence | null, date: ISODate): Repeat {
  if (!r) return 'none'
  const days = r.byWeekday ?? []
  const plainDays = days.length === 0 || (days.length === 1 && days[0] === fromISO(date).getDay())
  return r.freq === 'weekly' && r.interval === 1 && plainDays ? 'weekly' : 'custom'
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

/** First step of a new appointment: what kind of thing is being scheduled. */
function KindPicker({ onPick }: { onPick: (k: EventKind) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {EVENT_KINDS.map((k) => {
        const Icon = KIND_ICONS[k]
        return (
          <button
            key={k}
            type="button"
            onClick={() => onPick(k)}
            className="flex flex-col items-start gap-2 rounded-2xl border border-line bg-white p-4 text-start transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md focus-visible:border-brand-500"
          >
            <span className={`flex size-11 items-center justify-center rounded-xl text-white ${KIND_STYLES[k].swatch}`}>
              <Icon className="size-6" />
            </span>
            <span className="text-lg font-bold">{EVENT_KIND_LABELS[k]}</span>
            <span className="text-sm leading-snug text-muted">{KIND_HINTS[k]}</span>
          </button>
        )
      })}
    </div>
  )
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
  const presetKind: EventKind | null = event?.kind ?? (initialStudentId ? 'student' : null)
  const [kind, setKind] = useState<EventKind | null>(presetKind)
  const [kindLabel, setKindLabel] = useState(event?.kindLabel ?? '')
  const [studentId, setStudentId] = useState<number | null>(event?.studentId ?? initialStudentId ?? null)
  const [title, setTitle] = useState(event?.title ?? '')
  const [day, setDay] = useState<ISODate>(event?.date ?? date ?? todayISO())
  const [allDay, setAllDay] = useState(event?.allDay ?? false)
  const [start, setStart] = useState(event?.startTime ?? '10:00')
  const [end, setEnd] = useState(event?.endTime ?? '10:45')
  const [location, setLocation] = useState(event?.location ?? '')
  const [notes, setNotes] = useState(event?.notes ?? '')
  const initialRecurrence = event?.recurrence ?? null
  const [repeat, setRepeat] = useState<Repeat>(repeatOf(initialRecurrence, event?.date ?? day))
  const [freq, setFreq] = useState<RecurrenceFreq>(initialRecurrence?.freq ?? 'weekly')
  const [every, setEvery] = useState(initialRecurrence?.interval ?? 1)
  const [weekdays, setWeekdays] = useState<number[]>(
    initialRecurrence?.byWeekday?.length ? initialRecurrence.byWeekday : [fromISO(event?.date ?? day).getDay()]
  )
  const [until, setUntil] = useState<ISODate | null>(initialRecurrence?.until ?? null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmClash, setConfirmClash] = useState(false)

  const isSeries = !!event?.recurrence
  const student = students.data?.find((s) => s.id === studentId)
  const typeName = kind === 'custom' ? kindLabel.trim() || 'אירוע' : kind ? EVENT_KIND_LABELS[kind] : ''
  const defaultTitle = kind === 'student' ? (student ? `פגישה עם ${student.name}` : '') : typeName
  const canSave =
    !saving &&
    kind !== null &&
    (title.trim() !== '' || defaultTitle !== '') &&
    (kind !== 'student' || studentId !== null) &&
    (kind !== 'custom' || kindLabel.trim() !== '') &&
    (repeat !== 'custom' || freq !== 'weekly' || weekdays.length > 0)

  const changeStart = (v: string) => {
    // Keep the same length when the start time moves.
    const length = start && end ? minutesBetween(start, end) : 45
    setStart(v)
    if (v) setEnd(addMinutes(v, length > 0 ? length : 45))
  }

  const recurrence = (): Recurrence | null => {
    if (repeat === 'none') return null
    if (repeat === 'weekly') return { freq: 'weekly', interval: 1, until }
    const r: Recurrence = { freq, interval: Math.max(1, Math.min(99, Math.floor(every) || 1)), until }
    if (freq === 'weekly') r.byWeekday = [...weekdays].sort()
    return r
  }

  // Look for anything already in the calendar at the same time as what is being scheduled.
  const draft: CalendarEvent = {
    id: event?.id ?? 0,
    title: title.trim() || defaultTitle || typeName,
    kind: kind ?? 'meeting',
    kindLabel,
    studentId,
    date: day,
    allDay,
    startTime: allDay ? null : start || null,
    endTime: allDay ? null : end || null,
    location,
    notes,
    recurrence: recurrence(),
    exdates: event?.exdates ?? [],
    createdAt: '',
    updatedAt: ''
  }
  const today = todayISO()
  const range = conflictWindow(draft, today)
  const nearby = useLoad(() => api.events.listInRange(range.from, range.to), [range.from, range.to])
  const conflicts = kind && nearby.data ? findConflicts(draft, nearby.data, today) : []

  // Saving over a clash asks once more, so it isn't missed.
  const save = () => {
    if (conflicts.length > 0) setConfirmClash(true)
    else void doSave()
  }

  const doSave = async () => {
    if (!kind) return
    const input: EventInput = {
      title: title.trim() || defaultTitle,
      kind,
      kindLabel: kind === 'custom' ? kindLabel.trim() : '',
      studentId: kind === 'student' ? studentId : null,
      date: day,
      allDay,
      startTime: allDay ? null : start,
      endTime: allDay ? null : end || null,
      location,
      notes,
      recurrence: recurrence(),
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

  // Step 1: choose the type.
  if (!kind) {
    return (
      <Modal title="מה קובעים?" onClose={onClose} width="max-w-2xl">
        <KindPicker
          onPick={(k) => {
            setKind(k)
            if (k === 'event') setAllDay(true)
          }}
        />
      </Modal>
    )
  }

  const KindIcon = KIND_ICONS[kind]
  const toggleWeekday = (d: number) =>
    setWeekdays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort()))

  return (
    <>
      <Modal
        title={event ? `עריכת ${typeName}` : `קביעת ${typeName}`}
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
          {/* The chosen type, with a way back to the picker. */}
          <div className="flex items-center gap-3">
            <span className={`flex size-10 items-center justify-center rounded-xl text-white ${KIND_STYLES[kind].swatch}`}>
              <KindIcon className="size-5" />
            </span>
            <span className="text-lg font-bold">{EVENT_KIND_LABELS[kind]}</span>
            <button
              type="button"
              onClick={() => setKind(null)}
              className="ms-auto flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-brand-700 hover:bg-brand-50"
            >
              <ArrowRight className="size-4" />
              שינוי סוג
            </button>
          </div>

          {kind === 'custom' && (
            <Field label="איך לקרוא לזה?" hint="השם יופיע ביומן ליד הכותרת.">
              <input
                className="field"
                value={kindLabel}
                onChange={(e) => setKindLabel(e.target.value)}
                placeholder="למשל: השתלמות"
                maxLength={40}
                autoFocus
              />
            </Field>
          )}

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

          <Field label="כותרת (לא חובה)">
            <input
              className="field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={defaultTitle || TITLE_PLACEHOLDERS[kind]}
              maxLength={200}
            />
          </Field>

          {isSeries && occurrenceDate && occurrenceDate !== event?.date && (
            <div className="rounded-xl bg-brand-50 px-4 py-2.5 text-sm text-brand-900">
              זה חוזר על עצמו. שינויים כאן יחולו על כל הסדרה. התאריך למטה הוא תאריך הפעם הראשונה.
            </div>
          )}

          <Field label={isSeries ? 'תאריך הפעם הראשונה' : 'תאריך'}>
            <DatePicker value={day} onChange={(d) => d && setDay(d)} />
          </Field>

          <div className="flex flex-wrap items-end gap-3">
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

          {conflicts.length > 0 && (
            <div role="alert" className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
              <div>
                <div className="font-bold">שימו לב: בזמן הזה כבר יש ביומן</div>
                <ConflictList conflicts={conflicts} withDates={!!draft.recurrence} />
              </div>
            </div>
          )}

          <div>
            <span className="label">חזרה</span>
            <Segmented
              value={repeat}
              onChange={(r) => {
                setRepeat(r)
                if (r === 'custom' && weekdays.length === 0) setWeekdays([fromISO(day).getDay()])
              }}
              options={[
                { value: 'none', label: 'חד פעמי' },
                { value: 'weekly', label: 'כל שבוע' },
                { value: 'custom', label: 'מותאם אישית' }
              ]}
            />
          </div>

          {repeat === 'weekly' && (
            <p className="text-sm text-muted">כל שבוע ביום {WEEKDAYS_SHORT_HE[fromISO(day).getDay()]}, לפי התאריך שנבחר.</p>
          )}

          {repeat === 'custom' && (
            <div className="space-y-3 rounded-2xl border border-line bg-canvas/60 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">חוזר כל</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  className="field w-20 text-center"
                  value={every}
                  onChange={(e) => setEvery(Number(e.target.value))}
                  aria-label="כל כמה"
                />
                <select className="field w-32" value={freq} onChange={(e) => setFreq(e.target.value as RecurrenceFreq)} aria-label="יחידת זמן">
                  {FREQ_UNITS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
              {freq === 'weekly' && (
                <div>
                  <span className="label">בימים</span>
                  <div className="flex gap-1.5">
                    {WEEKDAYS_SHORT_HE.map((name, d) => (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={weekdays.includes(d)}
                        onClick={() => toggleWeekday(d)}
                        className={`size-11 rounded-xl font-bold transition ${
                          weekdays.includes(d) ? 'bg-brand-600 text-white' : 'border border-line-strong bg-white text-ink hover:bg-brand-50'
                        }`}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  {weekdays.length === 0 && <p className="mt-1 text-sm text-red-700">צריך לבחור לפחות יום אחד.</p>}
                </div>
              )}
              {(freq === 'monthly' || freq === 'yearly') && (
                <p className="text-sm text-muted">
                  {freq === 'monthly'
                    ? `ב-${fromISO(day).getDate()} בחודש, לפי התאריך שנבחר.`
                    : `ב-${formatGregorian(day, false)}, לפי התאריך שנבחר.`}
                </p>
              )}
            </div>
          )}

          {repeat !== 'none' && (
            <Field label="עד תאריך (לא חובה)">
              <DatePicker value={until} onChange={setUntil} allowClear placeholder="ללא תאריך סיום" />
            </Field>
          )}

          <Field label={kind === 'phone' ? 'מספר טלפון או עם מי מדברים (לא חובה)' : 'מיקום'}>
            <input
              className="field"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={kind === 'phone' ? 'למשל: 050-0000000' : 'למשל: חדר 12'}
              maxLength={200}
            />
          </Field>
          <Field label="הערות">
            <textarea className="field min-h-24 resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={5000} />
          </Field>
          <ErrorNote message={error} />
          <button type="submit" hidden />
        </form>
      </Modal>

      {confirmClash && (
        <ConfirmDialog
          title="כבר יש משהו בזמן הזה"
          message={
            <>
              <ConflictList conflicts={conflicts} withDates={!!draft.recurrence} />
              <p className="mt-3">לשמור בכל זאת?</p>
            </>
          }
          actions={[
            {
              label: 'לשמור בכל זאת',
              variant: 'primary',
              onClick: () => {
                setConfirmClash(false)
                void doSave()
              }
            }
          ]}
          onClose={() => setConfirmClash(false)}
        />
      )}

      {confirmDelete && event && (
        <ConfirmDialog
          title={`מחיקת ${typeName}`}
          message={
            isSeries && occurrenceDate ? (
              <>
                זה חוזר על עצמו. למחוק רק את הפעם של{' '}
                <b>
                  {formatHebrew(occurrenceDate, false)} ({formatGregorian(occurrenceDate, false)})
                </b>
                , או את כל הסדרה?
              </>
            ) : (
              <>
                למחוק את <b>{event.title}</b>?
              </>
            )
          }
          actions={
            isSeries && occurrenceDate
              ? [
                  { label: 'רק את הפעם הזו', variant: 'primary', onClick: () => void remove(true) },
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
