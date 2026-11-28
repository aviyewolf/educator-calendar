import { useMemo, useState } from 'react'
import { Archive, PenLine, Plus, Search, UserRound } from 'lucide-react'
import { api } from '@/lib/api'
import { useLoad, useNavigate, useOpenDialog } from '@/lib/data'
import { usePendingSessions } from '@/lib/pending'
import { ErrorNote } from '@/components/ui'
import { StudentFile } from '@/components/StudentFile'
import { formatGregorian } from '@shared/dates'
import { formatHebrew } from '@shared/hebrew'
import type { SessionNote } from '@shared/types'

export function StudentsPage({ studentId }: { studentId: number | null }) {
  const navigate = useNavigate()
  const openDialog = useOpenDialog()
  const students = useLoad(() => api.students.list(), [])
  const allNotes = useLoad(() => api.sessions.listInRange('1900-01-01', '2999-12-31'), [])
  const pending = usePendingSessions()
  const [query, setQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)

  const lastSession = useMemo(() => {
    const map = new Map<number, SessionNote>()
    for (const n of allNotes.data ?? []) {
      if (n.status !== 'held') continue
      const cur = map.get(n.studentId)
      if (!cur || n.date > cur.date) map.set(n.studentId, n)
    }
    return map
  }, [allNotes.data])

  const pendingByStudent = useMemo(() => {
    const map = new Map<number, number>()
    for (const p of pending) if (p.event.studentId) map.set(p.event.studentId, (map.get(p.event.studentId) ?? 0) + 1)
    return map
  }, [pending])

  const q = query.trim()
  const list = (students.data ?? []).filter(
    (s) => (showArchived ? s.archived : !s.archived) && (!q || s.name.includes(q) || s.className.includes(q))
  )
  const archivedCount = (students.data ?? []).filter((s) => s.archived).length
  const nameOf = (id: number | null) => students.data?.find((s) => s.id === id)?.name ?? ''

  return (
    <div className="flex h-full gap-4 p-5">
      <aside className="flex w-80 shrink-0 flex-col gap-3 overflow-hidden">
        <div className="flex items-center gap-2">
          <h1 className="me-auto text-[1.9rem] font-extrabold text-brand-900">תלמידים</h1>
          <button
            type="button"
            onClick={() => openDialog({ type: 'student' })}
            className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 font-semibold text-white shadow-sm hover:bg-brand-700"
          >
            <Plus className="size-5" />
            תלמיד חדש
          </button>
        </div>

        {pending.length > 0 && (
          <section className="rounded-2xl border border-amber-300 bg-amber-50 p-3">
            <h2 className="mb-1.5 flex items-center gap-1.5 font-bold text-amber-900">
              <PenLine className="size-4" />
              ממתינות לסיכום ({pending.length})
            </h2>
            <div className="scroll-thin max-h-48 space-y-1 overflow-y-auto">
              {pending.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => openDialog({ type: 'session', event: p.event, date: p.date })}
                  className="flex w-full items-center gap-2 rounded-lg bg-white/70 px-2.5 py-1.5 text-start hover:bg-white"
                >
                  <span className="min-w-0 flex-1 truncate font-semibold">{nameOf(p.event.studentId) || p.event.title}</span>
                  <span className="shrink-0 text-sm text-amber-800">
                    {formatHebrew(p.date, false)}
                    {p.event.startTime && !p.event.allDay && ` · ${p.event.startTime}`}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
          <input className="field bg-white ps-10" placeholder="חיפוש תלמיד…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>

        <ErrorNote message={students.error} />

        <div className="scroll-thin flex-1 space-y-1.5 overflow-y-auto">
          {students.data && list.length === 0 && (
            <div className="rounded-2xl border border-line bg-white p-6 text-center text-muted">
              {showArchived ? 'אין תלמידים בארכיון' : q ? 'לא נמצאו תלמידים' : 'עוד לא נוספו תלמידים'}
            </div>
          )}
          {list.map((s) => {
            const last = lastSession.get(s.id)
            const pendingCount = pendingByStudent.get(s.id) ?? 0
            const active = s.id === studentId
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => navigate('students', s.id)}
                className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-start transition ${
                  active ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-100' : 'border-line bg-white hover:border-brand-300'
                }`}
              >
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-leaf-100 text-leaf-700">
                  <UserRound className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">
                    {s.name}
                    {s.className && <span className="font-normal text-muted"> · {s.className}</span>}
                  </div>
                  <div className="truncate text-sm text-muted">
                    {last ? `פגישה אחרונה: ${formatHebrew(last.date, false)} (${formatGregorian(last.date, false)})` : 'אין עדיין סיכומים'}
                  </div>
                </div>
                {pendingCount > 0 && (
                  <span className="shrink-0 rounded-full bg-amber-500 px-2 py-0.5 text-sm font-bold text-white" title="ממתינות לסיכום">
                    {pendingCount}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {(archivedCount > 0 || showArchived) && (
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-semibold text-muted hover:bg-white"
          >
            <Archive className="size-4" />
            {showArchived ? 'חזרה לתלמידים פעילים' : `ארכיון (${archivedCount})`}
          </button>
        )}
      </aside>

      <main className="min-w-0 flex-1">
        {studentId && students.data?.some((s) => s.id === studentId) ? (
          <StudentFile key={studentId} studentId={studentId} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong bg-white/50 text-center text-muted">
            <UserRound className="mb-3 size-12 text-brand-300" />
            <div className="text-xl font-semibold">בחרו תלמיד כדי לפתוח את התיק שלו</div>
            <div className="mt-1">בתיק מופיעים כל הסיכומים לפי הסדר</div>
          </div>
        )}
      </main>
    </div>
  )
}
