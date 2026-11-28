import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useDataVersion, useLoad } from '@/lib/data'
import { Button } from './ui'

const NEW = -1

/** Pick a student, or add a new one on the spot. */
export function StudentSelect({
  value,
  onChange,
  allowNone,
  noneLabel = 'ללא'
}: {
  value: number | null
  onChange: (id: number | null) => void
  allowNone?: boolean
  noneLabel?: string
}) {
  const { bump } = useDataVersion()
  const students = useLoad(() => api.students.list(), [])
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [className, setClassName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const options = (students.data ?? []).filter((s) => !s.archived || s.id === value)

  const add = async () => {
    try {
      const s = await api.students.create({ name, className, notes: '' })
      onChange(s.id)
      setAdding(false)
      setName('')
      setClassName('')
      setError(null)
      bump()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  if (adding) {
    return (
      <div className="space-y-2 rounded-xl border border-brand-200 bg-brand-50/50 p-3">
        <div className="flex gap-2">
          <input
            className="field flex-1"
            placeholder="שם התלמיד (למשל: יוסי כ.)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                if (name.trim()) void add()
              }
            }}
          />
          <input className="field w-28" placeholder="כיתה" value={className} onChange={(e) => setClassName(e.target.value)} maxLength={50} />
        </div>
        {error && <div className="text-sm text-red-700">{error}</div>}
        <div className="flex gap-2">
          <Button variant="primary" onClick={add} disabled={!name.trim()}>
            הוספת תלמיד
          </Button>
          <Button variant="ghost" onClick={() => setAdding(false)}>
            ביטול
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex gap-2">
      <select
        className="field flex-1"
        value={value ?? ''}
        onChange={(e) => {
          const v = Number(e.target.value)
          if (v === NEW) setAdding(true)
          else onChange(e.target.value === '' ? null : v)
        }}
      >
        {(allowNone || value === null) && <option value="">{allowNone ? noneLabel : 'בחירת תלמיד…'}</option>}
        {options.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
            {s.className ? ` · ${s.className}` : ''}
          </option>
        ))}
        <option value={NEW}>+ תלמיד חדש…</option>
      </select>
      <button
        type="button"
        title="תלמיד חדש"
        aria-label="תלמיד חדש"
        onClick={() => setAdding(true)}
        className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-line-strong text-brand-700 hover:bg-brand-50"
      >
        <UserPlus className="size-5" />
      </button>
    </div>
  )
}
