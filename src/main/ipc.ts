import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { CHANNELS } from '@shared/api'
import {
  parseDate,
  parseEventInput,
  parseFixedDateInput,
  parseId,
  parseSessionInput,
  parseStudentInput,
  parseTaskInput
} from '@shared/validate'
import type { Repository } from './repo'

type Handler = (...args: unknown[]) => unknown
export type Handle = (channel: string, fn: Handler) => void

/** An ipcMain.handle wrapper that only accepts calls from this app's own pages. */
export function trustedHandle(isTrustedUrl: (url: string) => boolean): Handle {
  return (channel, fn) => {
    ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
      const url = event.senderFrame?.url ?? ''
      if (!isTrustedUrl(url)) throw new Error('בקשה ממקור לא מוכר')
      return fn(...args)
    })
  }
}

/**
 * Registers every database operation as an IPC handler. Arguments arriving from
 * the renderer are validated before they reach the database.
 */
export function registerIpc(repo: Repository, handle: Handle): void {

  handle(CHANNELS.eventsList, (from, to) => repo.listEventsInRange(parseDate(from), parseDate(to)))
  handle(CHANNELS.eventsForStudent, (id) => repo.listEventsForStudent(parseId(id)))
  handle(CHANNELS.eventsStudentSince, (from) => repo.listStudentMeetingsSince(parseDate(from)))
  handle(CHANNELS.eventsCreate, (input) => repo.createEvent(parseEventInput(input)))
  handle(CHANNELS.eventsUpdate, (id, input) => repo.updateEvent(parseId(id), parseEventInput(input)))
  handle(CHANNELS.eventsRemove, (id) => repo.removeEvent(parseId(id)))
  handle(CHANNELS.eventsSkip, (id, date) => repo.skipOccurrence(parseId(id), parseDate(date)))

  handle(CHANNELS.tasksList, () => repo.listTasks())
  handle(CHANNELS.tasksCreate, (input) => repo.createTask(parseTaskInput(input)))
  handle(CHANNELS.tasksUpdate, (id, input) => repo.updateTask(parseId(id), parseTaskInput(input)))
  handle(CHANNELS.tasksSetDone, (id, done) => repo.setTaskDone(parseId(id), done === true))
  handle(CHANNELS.tasksRemove, (id) => repo.removeTask(parseId(id)))

  handle(CHANNELS.studentsList, () => repo.listStudents())
  handle(CHANNELS.studentsCreate, (input) => repo.createStudent(parseStudentInput(input)))
  handle(CHANNELS.studentsUpdate, (id, input) => repo.updateStudent(parseId(id), parseStudentInput(input)))
  handle(CHANNELS.studentsArchive, (id, archived) => repo.setStudentArchived(parseId(id), archived === true))
  handle(CHANNELS.studentsRemove, (id) => repo.removeStudent(parseId(id)))

  handle(CHANNELS.sessionsInRange, (from, to) => repo.listSessionsInRange(parseDate(from), parseDate(to)))
  handle(CHANNELS.sessionsForStudent, (id) => repo.listSessionsForStudent(parseId(id)))
  handle(CHANNELS.sessionsCreate, (input) => repo.createSession(parseSessionInput(input)))
  handle(CHANNELS.sessionsUpdate, (id, input) => repo.updateSession(parseId(id), parseSessionInput(input)))
  handle(CHANNELS.sessionsRemove, (id) => repo.removeSession(parseId(id)))

  handle(CHANNELS.fixedList, () => repo.listFixedDates())
  handle(CHANNELS.fixedCreate, (input) => repo.createFixedDate(parseFixedDateInput(input)))
  handle(CHANNELS.fixedUpdate, (id, input) =>
    repo.updateFixedDate(parseId(id), parseFixedDateInput(input))
  )
  handle(CHANNELS.fixedRemove, (id) => repo.removeFixedDate(parseId(id)))
}
