import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { CalendarEvent, FixedDate, ISODate, SessionNote, Student, Task } from '@shared/types'
import { errorMessage } from './api'

/** A counter that changes whenever data is saved, so every view reloads. */
const DataVersion = createContext<{ version: number; bump: () => void }>({ version: 0, bump: () => {} })

export function DataProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0)
  const bump = useCallback(() => setVersion((v) => v + 1), [])
  return <DataVersion.Provider value={{ version, bump }}>{children}</DataVersion.Provider>
}

export function useDataVersion() {
  return useContext(DataVersion)
}

export function useLoad<T>(load: () => Promise<T>, deps: unknown[]): { data: T | undefined; error: string | null } {
  const { version } = useDataVersion()
  const [data, setData] = useState<T>()
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    load()
      .then((d) => alive && (setData(d), setError(null)))
      .catch((e) => alive && setError(errorMessage(e)))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ...deps])
  return { data, error }
}

export type DialogState =
  | { type: 'event'; event?: CalendarEvent; date?: ISODate; occurrenceDate?: ISODate; studentId?: number }
  | { type: 'task'; task?: Task; dueDate?: ISODate | null }
  | { type: 'fixed'; fixed?: FixedDate }
  /** A session summary: for a calendar occurrence (event + date), an existing note, or a new one for a student. */
  | { type: 'session'; event?: CalendarEvent; date?: ISODate; note?: SessionNote; studentId?: number }
  | { type: 'student'; student?: Student }
  | null

export const DialogContext = createContext<(d: DialogState) => void>(() => {})

export function useOpenDialog() {
  return useContext(DialogContext)
}

export type Page = 'today' | 'calendar' | 'tasks' | 'students' | 'fixed' | 'settings'

/** Navigate to a page; for 'students', optionally open a specific student file. */
export const NavContext = createContext<(page: Page, studentId?: number) => void>(() => {})

export function useNavigate() {
  return useContext(NavContext)
}

/** The current time, refreshed every minute (so meetings that just ended update). */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}
