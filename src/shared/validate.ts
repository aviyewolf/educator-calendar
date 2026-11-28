import { isValidISO, isValidTime } from './dates'
import { isValidHebrewDate } from './fixedDates'
import { EVENT_KINDS, type EventKind } from './types'
import type {
  CalendarBasis,
  EventInput,
  FixedDateInput,
  FixedDateKind,
  ISODate,
  AppSettings,
  Recurrence,
  SessionNoteInput,
  StudentInput,
  TaskInput
} from './types'

/** Thrown when input coming over IPC is malformed. */
export class ValidationError extends Error {}

function obj(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new ValidationError('קלט לא תקין')
  return v as Record<string, unknown>
}

function text(v: unknown, max: number, field: string, required = false): string {
  if (v === undefined || v === null) v = ''
  if (typeof v !== 'string') throw new ValidationError(`שדה לא תקין: ${field}`)
  const s = v.trim()
  if (required && !s) throw new ValidationError(`חסר: ${field}`)
  if (s.length > max) throw new ValidationError(`ארוך מדי: ${field}`)
  return s
}

function date(v: unknown, field: string): ISODate {
  if (!isValidISO(v)) throw new ValidationError(`תאריך לא תקין: ${field}`)
  return v
}

function optionalDate(v: unknown, field: string): ISODate | null {
  return v === null || v === undefined || v === '' ? null : date(v, field)
}

function int(v: unknown, min: number, max: number, field: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) {
    throw new ValidationError(`מספר לא תקין: ${field}`)
  }
  return v
}

export function parseId(v: unknown): number {
  return int(v, 1, Number.MAX_SAFE_INTEGER, 'id')
}

export function parseDate(v: unknown): ISODate {
  return date(v, 'date')
}

function recurrence(v: unknown): Recurrence | null {
  if (v === null || v === undefined) return null
  const r = obj(v)
  if (r.freq !== 'daily' && r.freq !== 'weekly' && r.freq !== 'monthly' && r.freq !== 'yearly') {
    throw new ValidationError('חזרה לא תקינה')
  }
  const out: Recurrence = { freq: r.freq, interval: int(r.interval, 1, 99, 'interval'), until: optionalDate(r.until, 'until') }
  if (r.freq === 'weekly' && r.byWeekday !== undefined && r.byWeekday !== null) {
    if (!Array.isArray(r.byWeekday)) throw new ValidationError('ימים לא תקינים')
    const days = [...new Set(r.byWeekday.map((d) => int(d, 0, 6, 'יום בשבוע')))].sort()
    if (days.length) out.byWeekday = days
  }
  return out
}

export function parseEventInput(v: unknown): EventInput {
  const o = obj(v)
  const allDay = o.allDay === true
  const startTime = allDay ? null : o.startTime
  const endTime = allDay ? null : o.endTime
  if (!allDay && !isValidTime(startTime)) throw new ValidationError('שעת התחלה לא תקינה')
  if (!allDay && endTime !== null && endTime !== undefined && !isValidTime(endTime)) {
    throw new ValidationError('שעת סיום לא תקינה')
  }
  const exdates = Array.isArray(o.exdates) ? o.exdates.map((d) => date(d, 'exdates')) : []
  if (o.kind !== undefined && !EVENT_KINDS.includes(o.kind as EventKind)) throw new ValidationError('סוג לא תקין')
  const kind = (o.kind as EventKind | undefined) ?? 'meeting'
  const kindLabel = kind === 'custom' ? text(o.kindLabel, 40, 'שם הסוג', true) : ''
  const studentId = kind === 'student' ? int(o.studentId, 1, Number.MAX_SAFE_INTEGER, 'תלמיד') : null
  const input: EventInput = {
    title: text(o.title, 200, 'כותרת', true),
    kind,
    kindLabel,
    studentId,
    date: date(o.date, 'תאריך'),
    allDay,
    startTime: allDay ? null : (startTime as string),
    endTime: allDay ? null : ((endTime as string | null | undefined) ?? null),
    location: text(o.location, 200, 'מיקום'),
    notes: text(o.notes, 5000, 'הערות'),
    recurrence: recurrence(o.recurrence),
    exdates
  }
  if (input.startTime && input.endTime && input.endTime < input.startTime) {
    throw new ValidationError('שעת הסיום לפני שעת ההתחלה')
  }
  if (input.recurrence?.until && input.recurrence.until < input.date) {
    throw new ValidationError('תאריך סיום החזרה לפני תאריך הפגישה')
  }
  return input
}

export function parseTaskInput(v: unknown): TaskInput {
  const o = obj(v)
  return {
    title: text(o.title, 300, 'כותרת', true),
    notes: text(o.notes, 5000, 'הערות'),
    dueDate: optionalDate(o.dueDate, 'תאריך יעד'),
    studentId: optionalId(o.studentId)
  }
}

function optionalId(v: unknown): number | null {
  return v === null || v === undefined ? null : int(v, 1, Number.MAX_SAFE_INTEGER, 'id')
}

export function parseStudentInput(v: unknown): StudentInput {
  const o = obj(v)
  return {
    name: text(o.name, 100, 'שם', true),
    className: text(o.className, 50, 'כיתה'),
    notes: text(o.notes, 10000, 'רקע')
  }
}

export function parseSessionInput(v: unknown): SessionNoteInput {
  const o = obj(v)
  if (o.status !== 'held' && o.status !== 'missed') throw new ValidationError('סטטוס לא תקין')
  if (o.startTime !== null && o.startTime !== undefined && !isValidTime(o.startTime)) {
    throw new ValidationError('שעה לא תקינה')
  }
  return {
    studentId: int(o.studentId, 1, Number.MAX_SAFE_INTEGER, 'תלמיד'),
    eventId: optionalId(o.eventId),
    date: date(o.date, 'תאריך'),
    startTime: (o.startTime as string | null | undefined) ?? null,
    status: o.status,
    summary: text(o.summary, 20000, 'סיכום'),
    nextStep: text(o.nextStep, 2000, 'צעד הבא')
  }
}

const KINDS: FixedDateKind[] = ['birthday', 'anniversary', 'yahrzeit', 'other']
const BASES: CalendarBasis[] = ['hebrew', 'gregorian']

export function parseFixedDateInput(v: unknown): FixedDateInput {
  const o = obj(v)
  if (!KINDS.includes(o.kind as FixedDateKind)) throw new ValidationError('סוג לא תקין')
  if (!BASES.includes(o.basis as CalendarBasis)) throw new ValidationError('לוח לא תקין')
  const basis = o.basis as CalendarBasis
  const year = o.year === null || o.year === undefined ? null : int(o.year, 1, 9999, 'שנה')
  const day = int(o.day, 1, 31, 'יום')
  const month = int(o.month, 1, basis === 'hebrew' ? 13 : 12, 'חודש')
  if (basis === 'hebrew' && !isValidHebrewDate(day, month, year)) {
    throw new ValidationError('התאריך העברי לא קיים')
  }
  if (basis === 'gregorian') {
    const maxDay = new Date(year ?? 2024, month, 0).getDate()
    if (day > maxDay) throw new ValidationError('התאריך הלועזי לא קיים')
  }
  return {
    title: text(o.title, 200, 'שם', true),
    kind: o.kind as FixedDateKind,
    basis,
    day,
    month,
    year,
    remindDaysBefore: int(o.remindDaysBefore ?? 0, 0, 60, 'תזכורת'),
    notes: text(o.notes, 2000, 'הערות')
  }
}

/** Validates a partial settings update; unknown keys are dropped. */
export function parseSettingsPatch(v: unknown): Partial<AppSettings> {
  const o = obj(v)
  const out: Partial<AppSettings> = {}
  if (o.remindBeforeMinutes !== undefined) out.remindBeforeMinutes = int(o.remindBeforeMinutes, 0, 120, 'דקות')
  if (o.morningTime !== undefined) {
    if (!isValidTime(o.morningTime)) throw new ValidationError('שעה לא תקינה')
    out.morningTime = o.morningTime
  }
  // The folder itself is only set through the folder picker in the main process; here it can only be reset.
  if (o.backupDir !== undefined) {
    if (o.backupDir !== '') throw new ValidationError('תיקייה לא תקינה')
    out.backupDir = ''
  }
  for (const key of ['notifyAfterStudentMeeting', 'morningSummary', 'openAtLogin', 'backupEnabled'] as const) {
    if (o[key] !== undefined) {
      if (typeof o[key] !== 'boolean') throw new ValidationError('ערך לא תקין')
      out[key] = o[key]
    }
  }
  return out
}
