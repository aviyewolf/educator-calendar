import { contextBridge, ipcRenderer } from 'electron'
import { CHANNELS, type Api } from '@shared/api'
import type { AppCommand } from '@shared/types'

const call =
  (channel: string) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (...args: unknown[]): Promise<any> =>
    ipcRenderer.invoke(channel, ...args)

const api: Api = {
  events: {
    listInRange: call(CHANNELS.eventsList),
    listForStudent: call(CHANNELS.eventsForStudent),
    listStudentMeetingsSince: call(CHANNELS.eventsStudentSince),
    create: call(CHANNELS.eventsCreate),
    update: call(CHANNELS.eventsUpdate),
    remove: call(CHANNELS.eventsRemove),
    skipOccurrence: call(CHANNELS.eventsSkip)
  },
  tasks: {
    list: call(CHANNELS.tasksList),
    create: call(CHANNELS.tasksCreate),
    update: call(CHANNELS.tasksUpdate),
    setDone: call(CHANNELS.tasksSetDone),
    remove: call(CHANNELS.tasksRemove)
  },
  students: {
    list: call(CHANNELS.studentsList),
    create: call(CHANNELS.studentsCreate),
    update: call(CHANNELS.studentsUpdate),
    setArchived: call(CHANNELS.studentsArchive),
    remove: call(CHANNELS.studentsRemove)
  },
  sessions: {
    listInRange: call(CHANNELS.sessionsInRange),
    listForStudent: call(CHANNELS.sessionsForStudent),
    create: call(CHANNELS.sessionsCreate),
    update: call(CHANNELS.sessionsUpdate),
    remove: call(CHANNELS.sessionsRemove)
  },
  settings: {
    get: call(CHANNELS.settingsGet),
    update: call(CHANNELS.settingsUpdate),
    testNotification: call(CHANNELS.settingsTest)
  },
  backup: {
    status: call(CHANNELS.backupStatus),
    runNow: call(CHANNELS.backupRun),
    chooseFolder: call(CHANNELS.backupChoose),
    openFolder: call(CHANNELS.backupOpen)
  },
  updates: {
    status: call(CHANNELS.updatesStatus),
    installNow: call(CHANNELS.updatesInstall)
  },
  app: {
    takeCommand: call(CHANNELS.appTakeCommand),
    onCommand(listener) {
      const wrapped = (_e: unknown, cmd: AppCommand) => listener(cmd)
      ipcRenderer.on(CHANNELS.appCommand, wrapped)
      return () => ipcRenderer.removeListener(CHANNELS.appCommand, wrapped)
    }
  },
  fixedDates: {
    list: call(CHANNELS.fixedList),
    create: call(CHANNELS.fixedCreate),
    update: call(CHANNELS.fixedUpdate),
    remove: call(CHANNELS.fixedRemove)
  }
}

contextBridge.exposeInMainWorld('api', api)
