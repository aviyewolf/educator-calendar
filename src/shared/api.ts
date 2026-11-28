import type {
  AppCommand,
  AppSettings,
  BackupStatus,
  UpdateStatus,
  CalendarEvent,
  EventInput,
  FixedDate,
  FixedDateInput,
  ISODate,
  SessionNote,
  SessionNoteInput,
  Student,
  StudentInput,
  Task,
  TaskInput
} from './types'

/** The bridge the renderer uses to reach the database in the main process. */
export interface Api {
  events: {
    /** Events (including recurring series) that may have occurrences between from and to. */
    listInRange(from: ISODate, to: ISODate): Promise<CalendarEvent[]>
    /** Every meeting (including series) linked to a student. */
    listForStudent(studentId: number): Promise<CalendarEvent[]>
    /** Every student meeting that may have occurrences on or after the given date. */
    listStudentMeetingsSince(from: ISODate): Promise<CalendarEvent[]>
    create(input: EventInput): Promise<CalendarEvent>
    update(id: number, input: EventInput): Promise<CalendarEvent>
    remove(id: number): Promise<void>
    /** Remove a single occurrence from a recurring series. */
    skipOccurrence(id: number, date: ISODate): Promise<CalendarEvent>
  }
  tasks: {
    list(): Promise<Task[]>
    create(input: TaskInput): Promise<Task>
    update(id: number, input: TaskInput): Promise<Task>
    setDone(id: number, done: boolean): Promise<Task>
    remove(id: number): Promise<void>
  }
  students: {
    list(): Promise<Student[]>
    create(input: StudentInput): Promise<Student>
    update(id: number, input: StudentInput): Promise<Student>
    setArchived(id: number, archived: boolean): Promise<Student>
    /** Deletes the student together with their meetings and summaries. */
    remove(id: number): Promise<void>
  }
  sessions: {
    listInRange(from: ISODate, to: ISODate): Promise<SessionNote[]>
    listForStudent(studentId: number): Promise<SessionNote[]>
    create(input: SessionNoteInput): Promise<SessionNote>
    update(id: number, input: SessionNoteInput): Promise<SessionNote>
    remove(id: number): Promise<void>
  }
  settings: {
    get(): Promise<AppSettings & { canOpenAtLogin: boolean }>
    update(patch: Partial<AppSettings>): Promise<AppSettings & { canOpenAtLogin: boolean }>
    /** Show a sample notification so the user can check Windows lets it through. */
    testNotification(): Promise<void>
  }
  backup: {
    status(): Promise<BackupStatus>
    /** Make a copy right now. */
    runNow(): Promise<BackupStatus>
    /** Let the user pick the folder for copies. */
    chooseFolder(): Promise<BackupStatus>
    openFolder(): Promise<void>
  }
  updates: {
    status(): Promise<UpdateStatus>
    /** Restart into a downloaded update. */
    installNow(): Promise<void>
  }
  app: {
    /** A command queued before the window was ready (e.g. the app was opened from a notification). */
    takeCommand(): Promise<AppCommand | null>
    /** Subscribe to commands; returns an unsubscribe function. */
    onCommand(listener: (cmd: AppCommand) => void): () => void
  }
  fixedDates: {
    list(): Promise<FixedDate[]>
    create(input: FixedDateInput): Promise<FixedDate>
    update(id: number, input: FixedDateInput): Promise<FixedDate>
    remove(id: number): Promise<void>
  }
}

/** IPC channel names, shared by main and preload. */
export const CHANNELS = {
  eventsList: 'events:listInRange',
  eventsForStudent: 'events:listForStudent',
  eventsStudentSince: 'events:listStudentMeetingsSince',
  eventsCreate: 'events:create',
  eventsUpdate: 'events:update',
  eventsRemove: 'events:remove',
  eventsSkip: 'events:skipOccurrence',
  tasksList: 'tasks:list',
  tasksCreate: 'tasks:create',
  tasksUpdate: 'tasks:update',
  tasksSetDone: 'tasks:setDone',
  tasksRemove: 'tasks:remove',
  studentsList: 'students:list',
  studentsCreate: 'students:create',
  studentsUpdate: 'students:update',
  studentsArchive: 'students:setArchived',
  studentsRemove: 'students:remove',
  sessionsInRange: 'sessions:listInRange',
  sessionsForStudent: 'sessions:listForStudent',
  sessionsCreate: 'sessions:create',
  sessionsUpdate: 'sessions:update',
  sessionsRemove: 'sessions:remove',
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  settingsTest: 'settings:testNotification',
  backupStatus: 'backup:status',
  backupRun: 'backup:runNow',
  backupChoose: 'backup:chooseFolder',
  backupOpen: 'backup:openFolder',
  updatesStatus: 'updates:status',
  updatesInstall: 'updates:installNow',
  appTakeCommand: 'app:takeCommand',
  appCommand: 'app:command',
  fixedList: 'fixedDates:list',
  fixedCreate: 'fixedDates:create',
  fixedUpdate: 'fixedDates:update',
  fixedRemove: 'fixedDates:remove'
} as const
