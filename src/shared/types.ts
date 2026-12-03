/** A calendar date in local time, formatted YYYY-MM-DD. */
export type ISODate = string
/** A wall-clock time, formatted HH:mm (24h). */
export type ClockTime = string

export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly' | 'yearly'

export interface Recurrence {
  freq: RecurrenceFreq
  /** Every N days / weeks / months / years. */
  interval: number
  /**
   * Weekly series only: the days of the week it repeats on (0 = Sunday … 6 = Saturday).
   * Missing or empty means the weekday of the first date.
   */
  byWeekday?: number[]
  /** Last date (inclusive) the series may occur on. */
  until: ISODate | null
}

/**
 * What kind of appointment this is. 'student' meetings are linked to a student
 * and get a summary afterwards; 'custom' uses the user's own label (kindLabel).
 */
export type EventKind = 'meeting' | 'phone' | 'student' | 'lesson' | 'committee' | 'event' | 'custom'

export const EVENT_KINDS: EventKind[] = ['meeting', 'phone', 'student', 'lesson', 'committee', 'event', 'custom']

export const EVENT_KIND_LABELS: Record<EventKind, string> = {
  meeting: 'פגישה',
  phone: 'פגישה טלפונית',
  student: 'פגישה עם תלמיד',
  lesson: 'שיעור',
  committee: 'ועד',
  event: 'אירוע',
  custom: 'מותאם אישית'
}

export interface CalendarEvent {
  id: number
  title: string
  kind: EventKind
  /** The user's own type name when kind is 'custom' (e.g. "השתלמות"); '' otherwise. */
  kindLabel: string
  /** Set when kind is 'student'. */
  studentId: number | null
  /** The date of the first occurrence. */
  date: ISODate
  allDay: boolean
  startTime: ClockTime | null
  endTime: ClockTime | null
  location: string
  notes: string
  recurrence: Recurrence | null
  /** Dates of single occurrences that were removed from a recurring series. */
  exdates: ISODate[]
  createdAt: string
  updatedAt: string
}

export type EventInput = Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>

export interface Task {
  id: number
  title: string
  notes: string
  dueDate: ISODate | null
  done: boolean
  doneAt: string | null
  /** Optional link to a student (e.g. a follow-up from a session). */
  studentId: number | null
  createdAt: string
  updatedAt: string
}

export type TaskInput = Pick<Task, 'title' | 'notes' | 'dueDate' | 'studentId'>

export type FixedDateKind = 'birthday' | 'anniversary' | 'yahrzeit' | 'other'
export type CalendarBasis = 'hebrew' | 'gregorian'

export interface FixedDate {
  id: number
  title: string
  kind: FixedDateKind
  basis: CalendarBasis
  /** Day of month in the chosen calendar. */
  day: number
  /** Month: 1-12 for Gregorian; Hebrew months use hebcal numbering (1 = Nisan … 7 = Tishrei, 12 = Adar / Adar I, 13 = Adar II). */
  month: number
  /** Original year (Hebrew or Gregorian), or null when unknown. */
  year: number | null
  /** Days before the date to remind (0 = no reminder). Used by notifications. */
  remindDaysBefore: number
  notes: string
  createdAt: string
  updatedAt: string
}

export type FixedDateInput = Omit<FixedDate, 'id' | 'createdAt' | 'updatedAt'>

export interface Student {
  id: number
  /** Display name. Keeping it short (first name + initial) limits what is stored. */
  name: string
  className: string
  /** Background notes shown at the top of the student file. */
  notes: string
  archived: boolean
  createdAt: string
  updatedAt: string
}

export type StudentInput = Pick<Student, 'name' | 'className' | 'notes'>

/** Whether a scheduled session actually took place. */
export type SessionStatus = 'held' | 'missed'

/** The summary written after a session with a student. */
export interface SessionNote {
  id: number
  studentId: number
  /** The calendar meeting this summarises, or null for a session that wasn't in the calendar (or whose meeting was deleted). */
  eventId: number | null
  /** The occurrence date. */
  date: ISODate
  startTime: ClockTime | null
  status: SessionStatus
  summary: string
  nextStep: string
  createdAt: string
  updatedAt: string
}

export type SessionNoteInput = Omit<SessionNote, 'id' | 'createdAt' | 'updatedAt'>

/** User preferences for reminders and start-up. */
export interface AppSettings {
  /** Minutes before a meeting to remind (0 = off). */
  remindBeforeMinutes: number
  /** Ask for a summary when a student meeting ends. */
  notifyAfterStudentMeeting: boolean
  /** Show a summary of the day once each morning. */
  morningSummary: boolean
  /** From what time (HH:mm) the morning summary and date reminders may appear. */
  morningTime: ClockTime
  /** Start the calendar when Windows starts. */
  openAtLogin: boolean
  /** Keep a daily copy of the database. */
  backupEnabled: boolean
  /** Folder for the daily copies; '' means choose automatically (Google Drive if installed, else Documents). */
  backupDir: string
}

export const DEFAULT_SETTINGS: AppSettings = {
  remindBeforeMinutes: 10,
  notifyAfterStudentMeeting: true,
  morningSummary: true,
  morningTime: '07:30',
  openAtLogin: true,
  backupEnabled: true,
  backupDir: ''
}

export interface BackupStatus {
  enabled: boolean
  /** Where copies are written. */
  dir: string
  /** How the folder was chosen. */
  location: 'drive' | 'documents' | 'custom'
  /** Time of the newest copy (ISO), if any. */
  lastBackupAt: string | null
  /** Number of copies kept. */
  copies: number
  /** The last error, if the latest attempt failed. */
  error: string | null
}

export interface UpdateStatus {
  currentVersion: string
  /** 'dev' when running from source, where updates don't apply. */
  state: 'dev' | 'idle' | 'checking' | 'downloading' | 'ready' | 'error'
  /** Version waiting to be installed (state 'ready'). */
  newVersion: string | null
  /** Last time a check finished (ISO). */
  checkedAt: string | null
}

/** Something the main process asks the window to show (e.g. after a notification is clicked). */
export type AppCommand =
  | { kind: 'today' }
  | { kind: 'summarize'; eventId: number; date: ISODate }
  | { kind: 'event'; eventId: number; date: ISODate }
  | { kind: 'students' }

/** Display name of an appointment's type ("שיעור", or the user's own label for custom types). */
export function kindName(ev: Pick<CalendarEvent, 'kind' | 'kindLabel'>): string {
  return ev.kind === 'custom' ? ev.kindLabel || EVENT_KIND_LABELS.custom : EVENT_KIND_LABELS[ev.kind]
}
