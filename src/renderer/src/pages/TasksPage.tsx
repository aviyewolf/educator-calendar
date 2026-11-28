import { useState } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useDataVersion, useLoad, useOpenDialog } from '@/lib/data'
import { TaskRow } from '@/components/TaskRow'
import { Button, ErrorNote } from '@/components/ui'
import { addDays, todayISO } from '@shared/dates'
import type { Task } from '@shared/types'

export function TasksPage() {
  const openDialog = useOpenDialog()
  const { bump } = useDataVersion()
  const tasks = useLoad(() => api.tasks.list(), [])
  const [quick, setQuick] = useState('')
  const [showDone, setShowDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const today = todayISO()
  const weekEnd = addDays(today, 7)
  const all = tasks.data ?? []
  const open = all.filter((t) => !t.done)
  const groups: { title: string; tone?: string; items: Task[] }[] = [
    { title: 'באיחור', tone: 'text-red-700', items: open.filter((t) => t.dueDate && t.dueDate < today) },
    { title: 'להיום', items: open.filter((t) => t.dueDate === today) },
    { title: 'בשבוע הקרוב', items: open.filter((t) => t.dueDate && t.dueDate > today && t.dueDate <= weekEnd) },
    { title: 'בהמשך', items: open.filter((t) => t.dueDate && t.dueDate > weekEnd) },
    { title: 'ללא תאריך', items: open.filter((t) => !t.dueDate) }
  ]
  const done = all
    .filter((t) => t.done)
    .sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''))

  const addQuick = async () => {
    const title = quick.trim()
    if (!title) return
    try {
      await api.tasks.create({ title, notes: '', dueDate: null, studentId: null })
      setQuick('')
      setError(null)
      bump()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <div className="scroll-thin h-full overflow-y-auto p-5">
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="flex items-center gap-3">
          <h1 className="me-auto text-[1.9rem] font-extrabold text-brand-900">משימות</h1>
          <Button variant="primary" onClick={() => openDialog({ type: 'task' })}>
            <Plus className="size-5" />
            משימה עם תאריך
          </Button>
        </header>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void addQuick()
          }}
        >
          <input className="field flex-1 bg-white" placeholder="משימה חדשה… (Enter להוספה)" value={quick} onChange={(e) => setQuick(e.target.value)} maxLength={300} />
          <Button type="submit" disabled={!quick.trim()}>
            הוספה
          </Button>
        </form>

        <ErrorNote message={error ?? tasks.error} />

        {tasks.data && open.length === 0 && (
          <div className="rounded-3xl border border-line bg-white p-10 text-center text-muted">
            <div className="text-lg font-semibold">אין משימות פתוחות 🎉</div>
          </div>
        )}

        {groups
          .filter((g) => g.items.length)
          .map((g) => (
            <section key={g.title} className="rounded-3xl border border-line bg-white p-4 shadow-sm">
              <h2 className={`mb-1 px-3 font-bold ${g.tone ?? 'text-brand-800'}`}>
                {g.title} <span className="font-normal text-muted">({g.items.length})</span>
              </h2>
              {g.items.map((t) => (
                <TaskRow key={t.id} task={t} showDate onOpen={() => openDialog({ type: 'task', task: t })} />
              ))}
            </section>
          ))}

        {done.length > 0 && (
          <section className="rounded-3xl border border-line bg-white/70 p-4">
            <button type="button" className="flex w-full items-center gap-2 px-3 font-bold text-muted" onClick={() => setShowDone((s) => !s)}>
              <ChevronDown className={`size-5 transition ${showDone ? '' : 'rotate-90'}`} />
              בוצעו ({done.length})
            </button>
            {showDone &&
              done.map((t) => <TaskRow key={t.id} task={t} showDate onOpen={() => openDialog({ type: 'task', task: t })} />)}
          </section>
        )}
      </div>
    </div>
  )
}
