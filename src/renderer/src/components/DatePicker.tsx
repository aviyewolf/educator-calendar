import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { formatGregorianShort, fromISO, todayISO, WEEKDAYS_SHORT_HE } from '@shared/dates'
import { formatHebrew, hebrewMonthRange, hebrewNumber, nextHebrewMonth, prevHebrewMonth, toHDate } from '@shared/hebrew'
import type { ISODate } from '@shared/types'
import { buildWeeks } from './MonthGrid'

/** A date field that shows both the Hebrew and the Gregorian date, with a Hebrew-month picker. */
export function DatePicker({
  value,
  onChange,
  allowClear,
  placeholder = 'בחירת תאריך'
}: {
  value: ISODate | null
  onChange: (d: ISODate | null) => void
  allowClear?: boolean
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState<ISODate>(value ?? todayISO())
  const ref = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<CSSProperties>({ visibility: 'hidden' })

  // The picker is rendered into <body> with fixed positioning so a scrolling dialog can't clip it.
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const btn = ref.current?.getBoundingClientRect()
      const pop = popRef.current?.getBoundingClientRect()
      if (!btn || !pop) return
      const below = btn.bottom + 8
      const top = below + pop.height <= window.innerHeight - 8 ? below : Math.max(8, btn.top - pop.height - 8)
      const right = Math.max(8, Math.min(window.innerWidth - btn.right, window.innerWidth - pop.width - 8))
      setPos({ top, right })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open, anchor])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!ref.current?.contains(t) && !popRef.current?.contains(t)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const range = hebrewMonthRange(anchor)
  const weeks = buildWeeks(range.start, range.end)
  const today = todayISO()

  return (
    <div ref={ref} className="relative">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setAnchor(value ?? todayISO())
            setOpen((o) => !o)
          }}
          className="field flex items-center gap-2 text-start"
        >
          <CalendarDays className="size-5 shrink-0 text-brand-600" />
          {value ? (
            <span>
              <span className="font-semibold">{formatHebrew(value)}</span>
              <span className="text-muted"> · {formatGregorianShort(value)}</span>
            </span>
          ) : (
            <span className="text-muted">{placeholder}</span>
          )}
        </button>
        {allowClear && value && (
          <button
            type="button"
            aria-label="ניקוי תאריך"
            title="ניקוי תאריך"
            onClick={() => onChange(null)}
            className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-line-strong text-muted hover:bg-brand-50"
          >
            <X className="size-5" />
          </button>
        )}
      </div>

      {open &&
        createPortal(
        <div
          ref={popRef}
          dir="rtl"
          style={pos}
          className="fixed z-[60] w-[22rem] rounded-2xl border border-line bg-white p-3 shadow-xl shadow-brand-950/15"
        >
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="החודש הקודם" onClick={() => setAnchor(prevHebrewMonth(anchor))} className="rounded-lg p-1.5 hover:bg-brand-50">
              <ChevronRight className="size-5" />
            </button>
            <div className="text-center">
              <div className="font-bold text-brand-900">{range.label}</div>
              <div className="text-xs text-muted">
                {formatGregorianShort(range.start)} – {formatGregorianShort(range.end)}
              </div>
            </div>
            <button type="button" aria-label="החודש הבא" onClick={() => setAnchor(nextHebrewMonth(anchor))} className="rounded-lg p-1.5 hover:bg-brand-50">
              <ChevronLeft className="size-5" />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-xs font-semibold text-muted">
            {WEEKDAYS_SHORT_HE.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          {weeks.map((week) => (
            <div key={week[0]} className="grid grid-cols-7">
              {week.map((d) => {
                const inMonth = d >= range.start && d <= range.end
                const isSel = d === value
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      onChange(d)
                      setOpen(false)
                    }}
                    className={`m-0.5 flex flex-col items-center rounded-lg py-1 leading-tight transition ${
                      isSel ? 'bg-brand-600 text-white' : d === today ? 'bg-brand-100 text-brand-900' : 'hover:bg-brand-50'
                    } ${inMonth ? '' : 'opacity-40'}`}
                  >
                    <span className="font-bold">{hebrewNumber(toHDate(d).getDate())}</span>
                    <span className={`text-[0.7rem] ${isSel ? 'text-brand-100' : 'text-muted'}`}>{fromISO(d).getDate()}</span>
                  </button>
                )
              })}
            </div>
          ))}
          <div className="mt-2 flex justify-between border-t border-line pt-2">
            <button
              type="button"
              className="rounded-lg px-2 py-1 text-sm font-semibold text-brand-700 hover:bg-brand-50"
              onClick={() => {
                onChange(today)
                setOpen(false)
              }}
            >
              היום
            </button>
            <input
              type="date"
              aria-label="מעבר לתאריך לועזי"
              className="rounded-lg border border-line px-2 py-0.5 text-sm"
              value={value ?? ''}
              onChange={(e) => e.target.value && setAnchor(e.target.value)}
            />
          </div>
        </div>,
          document.body
        )}
    </div>
  )
}
