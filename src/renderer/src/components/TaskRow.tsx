import { Check } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useDataVersion } from '@/lib/data'
import { formatGregorian, todayISO } from '@shared/dates'
import { formatHebrew } from '@shared/hebrew'
import type { Task } from '@shared/types'

export function TaskRow({
  task,
  onOpen,
  compact,
  showDate
}: {
  task: Task
  onOpen: () => void
  compact?: boolean
  showDate?: boolean
}) {
  const { bump } = useDataVersion()
  const overdue = !task.done && task.dueDate !== null && task.dueDate < todayISO()

  const toggle = async () => {
    try {
      await api.tasks.setDone(task.id, !task.done)
      bump()
    } catch (e) {
      alert(errorMessage(e))
    }
  }

  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl transition hover:bg-brand-50 ${compact ? 'px-1.5 py-1' : 'px-3 py-2.5'}`}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={task.done}
        aria-label={task.done ? 'סמן כלא בוצע' : 'סמן כבוצע'}
        onClick={toggle}
        className={`mt-0.5 flex shrink-0 items-center justify-center rounded-md border-2 transition ${
          compact ? 'size-5' : 'size-6'
        } ${task.done ? 'border-leaf-500 bg-leaf-500 text-white' : 'border-line-strong bg-white hover:border-brand-500'}`}
      >
        {task.done && <Check className="size-4" strokeWidth={3} />}
      </button>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-start">
        <div
          className={`leading-snug ${compact ? 'text-sm' : ''} ${task.done ? 'text-muted line-through' : 'font-medium text-ink'}`}
        >
          {task.title}
        </div>
        {showDate && task.dueDate && (
          <div className={`text-sm ${overdue ? 'font-semibold text-red-700' : 'text-muted'}`}>
            {formatHebrew(task.dueDate, false)} · {formatGregorian(task.dueDate, false)}
          </div>
        )}
      </button>
    </div>
  )
}
