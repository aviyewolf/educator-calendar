import { useMemo } from 'react'
import { Plus } from 'lucide-react'
import { api } from '@/lib/api'
import { useLoad, useOpenDialog } from '@/lib/data'
import { FIXED_ICONS } from '@/components/items'
import { Button, ErrorNote } from '@/components/ui'
import { diffDays, formatGregorian, fromISO, todayISO, WEEKDAYS_HE } from '@shared/dates'
import { formatHebrew } from '@shared/hebrew'
import { describeFixedDate, describeYears, FIXED_KIND_LABELS, nextOccurrence } from '@shared/fixedDates'

function inDays(n: number): string {
  if (n === 0) return 'היום'
  if (n === 1) return 'מחר'
  if (n === 2) return 'מחרתיים'
  if (n < 14) return `בעוד ${n} ימים`
  if (n < 60) return `בעוד ${Math.round(n / 7)} שבועות`
  return `בעוד ${Math.round(n / 30)} חודשים`
}

export function FixedDatesPage() {
  const openDialog = useOpenDialog()
  const fixed = useLoad(() => api.fixedDates.list(), [])
  const today = todayISO()

  const rows = useMemo(
    () =>
      (fixed.data ?? [])
        .map((f) => ({ f, next: nextOccurrence(f, today) }))
        .sort((a, b) => (a.next?.date ?? '9999').localeCompare(b.next?.date ?? '9999')),
    [fixed.data, today]
  )

  return (
    <div className="scroll-thin h-full overflow-y-auto p-5">
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="flex items-center gap-3">
          <div className="me-auto">
            <h1 className="text-[1.9rem] font-extrabold text-brand-900">תאריכים קבועים</h1>
            <div className="text-muted">ימי הולדת, ימי נישואין ואזכרות, לפי התאריך העברי או הלועזי</div>
          </div>
          <Button variant="primary" onClick={() => openDialog({ type: 'fixed' })}>
            <Plus className="size-5" />
            תאריך חדש
          </Button>
        </header>

        <ErrorNote message={fixed.error} />

        {fixed.data && rows.length === 0 && (
          <div className="rounded-3xl border border-line bg-white p-10 text-center text-muted">
            <div className="text-lg font-semibold">עוד לא נוספו תאריכים קבועים</div>
            <div className="mt-1">אפשר להתחיל מימי ההולדת של המשפחה</div>
          </div>
        )}

        <div className="grid gap-3">
          {rows.map(({ f, next }) => {
            const Icon = FIXED_ICONS[f.kind]
            const days = next ? diffDays(today, next.date) : null
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => openDialog({ type: 'fixed', fixed: f })}
                className="flex items-center gap-4 rounded-2xl border border-line bg-white p-4 text-start shadow-sm transition hover:border-brand-300 hover:bg-brand-50/40"
              >
                <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                  <Icon className="size-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-lg font-bold">{f.title}</div>
                  <div className="text-muted">
                    {FIXED_KIND_LABELS[f.kind]} · {describeFixedDate(f)} ({f.basis === 'hebrew' ? 'עברי' : 'לועזי'})
                  </div>
                </div>
                {next && days !== null && (
                  <div className="shrink-0 text-end">
                    <div className={`font-bold ${days <= 7 ? 'text-brand-700' : 'text-ink'}`}>{inDays(days)}</div>
                    <div className="text-sm text-muted">
                      יום {WEEKDAYS_HE[fromISO(next.date).getDay()]}, {formatHebrew(next.date, false)} · {formatGregorian(next.date, false)}
                    </div>
                    {next.years !== null && <div className="text-sm font-semibold text-amber-700">{describeYears(f.kind, next.years)}</div>}
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
