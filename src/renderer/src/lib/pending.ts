import { useMemo } from 'react'
import { addDays, todayISO } from '@shared/dates'
import { PENDING_LOOKBACK_DAYS, pendingSessions } from '@shared/sessions'
import { api } from './api'
import { useLoad, useNow } from './data'

/** Student meetings that have ended and still need a summary. */
export function usePendingSessions() {
  const now = useNow()
  const today = todayISO()
  const from = addDays(today, -PENDING_LOOKBACK_DAYS)
  const events = useLoad(() => api.events.listStudentMeetingsSince(from), [from])
  const notes = useLoad(() => api.sessions.listInRange(from, today), [from, today])
  return useMemo(
    () => pendingSessions(events.data ?? [], notes.data ?? [], now),
    [events.data, notes.data, now]
  )
}
