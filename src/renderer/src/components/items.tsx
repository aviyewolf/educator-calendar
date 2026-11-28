import { Cake, CircleCheck, CircleSlash, Flame, Heart, PenLine, Repeat, Square, Star } from 'lucide-react'
import type { OccurrenceStatus } from '@shared/sessions'
import type { DayHoliday, HolidayCategory } from '@shared/hebrew'
import type { FixedOccurrence } from '@shared/fixedDates'
import { describeYears } from '@shared/fixedDates'
import type { Occurrence } from '@shared/recurrence'
import { kindName, type FixedDateKind, type Task } from '@shared/types'
import { KIND_ICONS, KIND_STYLES } from './eventKinds'

export const HOLIDAY_STYLE: Record<HolidayCategory, string> = {
  yomtov: 'bg-leaf-100 text-leaf-800 font-bold',
  majorFast: 'bg-slate-100 text-slate-700 font-semibold',
  erev: 'bg-leaf-50 text-leaf-700 font-semibold',
  cholHamoed: 'bg-leaf-50 text-leaf-700',
  roshChodesh: 'bg-brand-50 text-brand-700',
  modern: 'bg-sky-50 text-sky-800',
  minor: 'bg-leaf-50 text-leaf-700',
  minorFast: 'bg-slate-50 text-slate-600',
  parasha: 'text-muted',
  specialShabbat: 'text-muted',
  other: 'text-muted'
}

export function HolidayChip({ holiday, compact }: { holiday: DayHoliday; compact?: boolean }) {
  return (
    <div
      className={`truncate rounded-md px-1.5 ${compact ? 'py-px text-[0.78rem]' : 'py-0.5 text-sm'} ${HOLIDAY_STYLE[holiday.category]}`}
      title={holiday.title}
    >
      {holiday.title}
    </div>
  )
}

export const FIXED_ICONS: Record<FixedDateKind, typeof Cake> = {
  birthday: Cake,
  anniversary: Heart,
  yahrzeit: Flame,
  other: Star
}

export function FixedChip({ occ, compact, onClick }: { occ: FixedOccurrence; compact?: boolean; onClick?: () => void }) {
  const Icon = FIXED_ICONS[occ.fixed.kind]
  const years = describeYears(occ.fixed.kind, occ.years)
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onClick?.()
      }}
      title={years ? `${occ.fixed.title} · ${years}` : occ.fixed.title}
      className={`flex w-full items-center gap-1 truncate rounded-md bg-amber-50 text-start text-amber-900 hover:bg-amber-100 ${
        compact ? 'px-1.5 py-px text-[0.78rem]' : 'px-2 py-1 text-sm'
      }`}
    >
      <Icon className={`${compact ? 'size-3' : 'size-4'} shrink-0 text-amber-600`} />
      <span className="truncate">{occ.fixed.title}</span>
      {!compact && years && <span className="ms-auto shrink-0 text-amber-700">{years}</span>}
    </button>
  )
}

export function TaskChip({ task, onClick }: { task: Task; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      title={`משימה: ${task.title}`}
      className="flex w-full items-center gap-1 truncate rounded-md px-1.5 py-px text-start text-[0.78rem] text-ink hover:bg-brand-50"
    >
      <Square className="size-3 shrink-0 text-brand-600" />
      <span className="truncate">{task.title}</span>
    </button>
  )
}

export const STATUS_LABELS: Record<OccurrenceStatus, string> = {
  summarized: 'סוכמה',
  missed: 'לא התקיימה',
  pending: 'ממתינה לסיכום',
  upcoming: 'עתידית'
}

/** Small marker for a student meeting: summarized ✓, missed, or waiting for a summary. */
export function StatusMark({ status, size = 'sm' }: { status: OccurrenceStatus | null; size?: 'sm' | 'md' }) {
  const cls = size === 'sm' ? 'size-3.5' : 'size-4'
  if (status === 'summarized') return <CircleCheck className={`${cls} shrink-0 text-leaf-600`} aria-label="סוכמה" />
  if (status === 'missed') return <CircleSlash className={`${cls} shrink-0 text-slate-500`} aria-label="לא התקיימה" />
  if (status === 'pending') return <PenLine className={`${cls} shrink-0 text-amber-600`} aria-label="ממתינה לסיכום" />
  return null
}

export function EventChip({
  occ,
  status,
  onClick
}: {
  occ: Occurrence
  status?: OccurrenceStatus | null
  onClick: () => void
}) {
  const ev = occ.event
  const student = ev.kind === 'student'
  const Icon = KIND_ICONS[ev.kind]
  // Each type has its own colour; a student meeting waiting for a summary turns amber.
  const style =
    status === 'pending'
      ? 'border-s-[3px] border-amber-500 bg-amber-50 text-amber-950 hover:bg-amber-100'
      : `border-s-[3px] ${KIND_STYLES[ev.kind].chip}`
  const tip = [kindName(ev), ev.title, status ? STATUS_LABELS[status] : ''].filter(Boolean).join(' · ')
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      title={tip}
      className={`flex w-full items-center gap-1 truncate rounded-md px-1.5 py-px text-start text-[0.8rem] transition ${style}`}
    >
      {!ev.allDay && ev.startTime && <span className="shrink-0 font-semibold tabular-nums">{ev.startTime}</span>}
      {ev.kind !== 'meeting' && <Icon className={`size-3 shrink-0 ${KIND_STYLES[ev.kind].icon}`} />}
      {/* Cells are narrow: for student meetings the icon already says "meeting with", so show just the name. */}
      <span className="truncate">{student ? ev.title.replace(/^פגישה עם /, '') : ev.title}</span>
      <StatusMark status={status ?? null} size="sm" />
      {!student && ev.recurrence && <Repeat className="size-3 shrink-0 opacity-60" />}
    </button>
  )
}
