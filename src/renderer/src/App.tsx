import { useCallback, useEffect, useState } from 'react'
import { Sidebar } from '@/components/Sidebar'
import { EventDialog } from '@/components/EventDialog'
import { TaskDialog } from '@/components/TaskDialog'
import { FixedDateDialog } from '@/components/FixedDateDialog'
import { SessionDialog } from '@/components/SessionDialog'
import { StudentDialog } from '@/components/StudentDialog'
import { CalendarPage } from '@/pages/CalendarPage'
import { TasksPage } from '@/pages/TasksPage'
import { FixedDatesPage } from '@/pages/FixedDatesPage'
import { StudentsPage } from '@/pages/StudentsPage'
import { TodayPage } from '@/pages/TodayPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { api } from '@/lib/api'
import type { AppCommand } from '@shared/types'
import { DataProvider, DialogContext, NavContext, useDataVersion, type DialogState, type Page } from '@/lib/data'
import { todayISO } from '@shared/dates'

/** Re-render once the date changes (the app may stay open overnight). */
function useMidnightRefresh() {
  const { bump } = useDataVersion()
  useEffect(() => {
    let day = todayISO()
    const timer = setInterval(() => {
      if (todayISO() !== day) {
        day = todayISO()
        bump()
      }
    }, 60_000)
    return () => clearInterval(timer)
  }, [bump])
}

function Shell() {
  const [page, setPage] = useState<Page>('today')
  const [studentId, setStudentId] = useState<number | null>(null)
  const [dialog, setDialog] = useState<DialogState>(null)
  const close = () => setDialog(null)
  useMidnightRefresh()

  const navigate = useCallback((p: Page, id?: number) => {
    setPage(p)
    if (p === 'students' && id !== undefined) setStudentId(id)
  }, [])

  // Commands from the main process, e.g. a clicked notification.
  useEffect(() => {
    const run = async (cmd: AppCommand) => {
      if (cmd.kind === 'today') return setPage('today')
      if (cmd.kind === 'students') return setPage('students')
      const event = (await api.events.listInRange(cmd.date, cmd.date)).find((e) => e.id === cmd.eventId)
      if (!event) return setPage('today')
      if (cmd.kind === 'summarize') setDialog({ type: 'session', event, date: cmd.date })
      else {
        setPage('calendar')
        setDialog({ type: 'event', event, occurrenceDate: cmd.date })
      }
    }
    const unsubscribe = api.app.onCommand((cmd) => void run(cmd))
    void api.app.takeCommand().then((cmd) => cmd && run(cmd))
    return unsubscribe
  }, [])

  return (
    <NavContext.Provider value={navigate}>
      <DialogContext.Provider value={setDialog}>
        <div className="flex h-full">
          <Sidebar page={page} onNavigate={navigate} />
          <main className="min-w-0 flex-1">
            {page === 'today' && <TodayPage />}
            {page === 'calendar' && <CalendarPage />}
            {page === 'tasks' && <TasksPage />}
            {page === 'students' && <StudentsPage studentId={studentId} />}
            {page === 'fixed' && <FixedDatesPage />}
            {page === 'settings' && <SettingsPage />}
          </main>
        </div>
        {dialog?.type === 'event' && (
          <EventDialog
            event={dialog.event}
            date={dialog.date}
            occurrenceDate={dialog.occurrenceDate}
            studentId={dialog.studentId}
            onClose={close}
          />
        )}
        {dialog?.type === 'task' && <TaskDialog task={dialog.task} dueDate={dialog.dueDate} onClose={close} />}
        {dialog?.type === 'fixed' && <FixedDateDialog fixed={dialog.fixed} onClose={close} />}
        {dialog?.type === 'session' && (
          <SessionDialog
            key={`${dialog.event?.id}:${dialog.date}:${dialog.note?.id}`}
            event={dialog.event}
            date={dialog.date}
            note={dialog.note}
            studentId={dialog.studentId}
            onClose={close}
          />
        )}
        {dialog?.type === 'student' && <StudentDialog student={dialog.student} onClose={close} />}
      </DialogContext.Provider>
    </NavContext.Provider>
  )
}

export function App() {
  return (
    <DataProvider>
      <Shell />
    </DataProvider>
  )
}
