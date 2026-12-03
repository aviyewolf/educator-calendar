import { BookOpen, GraduationCap, Landmark, PartyPopper, PencilLine, Phone, Users } from 'lucide-react'
import { kindName, type CalendarEvent, type EventKind } from '@shared/types'

export const KIND_ICONS: Record<EventKind, typeof Users> = {
  meeting: Users,
  phone: Phone,
  student: GraduationCap,
  lesson: BookOpen,
  committee: Landmark,
  event: PartyPopper,
  custom: PencilLine
}

/** Colours per type: [chip with a coloured start border, icon colour, solid swatch]. */
export const KIND_STYLES: Record<EventKind, { chip: string; icon: string; swatch: string }> = {
  meeting: { chip: 'border-brand-500 bg-brand-50 text-brand-900 hover:bg-brand-100', icon: 'text-brand-600', swatch: 'bg-brand-500' },
  phone: { chip: 'border-cyan-500 bg-cyan-50 text-cyan-900 hover:bg-cyan-100', icon: 'text-cyan-600', swatch: 'bg-cyan-500' },
  student: { chip: 'border-leaf-500 bg-leaf-50 text-leaf-800 hover:bg-leaf-100', icon: 'text-leaf-600', swatch: 'bg-leaf-500' },
  lesson: { chip: 'border-sky-500 bg-sky-50 text-sky-900 hover:bg-sky-100', icon: 'text-sky-600', swatch: 'bg-sky-500' },
  committee: { chip: 'border-violet-500 bg-violet-50 text-violet-900 hover:bg-violet-100', icon: 'text-violet-600', swatch: 'bg-violet-500' },
  event: { chip: 'border-rose-400 bg-rose-50 text-rose-900 hover:bg-rose-100', icon: 'text-rose-500', swatch: 'bg-rose-400' },
  custom: { chip: 'border-slate-400 bg-slate-100 text-slate-800 hover:bg-slate-200', icon: 'text-slate-500', swatch: 'bg-slate-400' }
}

/** One-line explanation shown on the type picker. */
export const KIND_HINTS: Record<EventKind, string> = {
  meeting: 'ישיבה, שיחה, פגישת עבודה',
  phone: 'שיחה בטלפון, עם הורים או עם הצוות',
  student: 'עם סיכום אחרי הפגישה ותיק תלמיד',
  lesson: 'שיעור בכיתה או בקבוצה',
  committee: 'ועד הורים, ועד עובדים, ועדה',
  event: 'טקס, טיול, יום מיוחד',
  custom: 'סוג משלך, למשל "השתלמות"'
}

/** Small coloured icon + type name, e.g. "📖 שיעור". */
export function KindTag({ ev, withName = true }: { ev: Pick<CalendarEvent, 'kind' | 'kindLabel'>; withName?: boolean }) {
  const Icon = KIND_ICONS[ev.kind]
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 font-semibold ${KIND_STYLES[ev.kind].icon}`}>
      <Icon className="size-4 shrink-0" />
      {withName && <span className="text-sm">{kindName(ev)}</span>}
    </span>
  )
}
