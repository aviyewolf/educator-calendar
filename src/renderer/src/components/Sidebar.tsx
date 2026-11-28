import { CalendarDays, CalendarHeart, ListChecks, Plus, Settings, Sun, UsersRound } from 'lucide-react'
import { formatGregorian, fromISO, todayISO, WEEKDAYS_HE } from '@shared/dates'
import { hebrewMonthName, hebrewNumber, holidaysInRange, toHDate } from '@shared/hebrew'
import { useOpenDialog, type Page } from '@/lib/data'
import { usePendingSessions } from '@/lib/pending'

const NAV: { page: Page; label: string; icon: typeof CalendarDays }[] = [
  { page: 'today', label: 'היום שלי', icon: Sun },
  { page: 'calendar', label: 'לוח שנה', icon: CalendarDays },
  { page: 'tasks', label: 'משימות', icon: ListChecks },
  { page: 'students', label: 'תלמידים', icon: UsersRound },
  { page: 'fixed', label: 'תאריכים קבועים', icon: CalendarHeart }
]

export function Sidebar({ page, onNavigate }: { page: Page; onNavigate: (p: Page) => void }) {
  const openDialog = useOpenDialog()
  const pending = usePendingSessions().length
  const today = todayISO()
  const hd = toHDate(today)
  const holidays = holidaysInRange(today, today).get(today) ?? []

  return (
    // On narrower screens (most laptops) the sidebar shrinks to an icon rail to leave room for the calendar.
    <nav className="flex w-[4.5rem] shrink-0 flex-col items-center bg-gradient-to-b from-brand-800 via-brand-900 to-brand-950 px-2 py-4 text-white min-[1500px]:w-64 min-[1500px]:items-stretch min-[1500px]:px-4">
      <div className="mb-6 flex items-center gap-3 pt-2 min-[1500px]:px-2">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-300 to-leaf-500 shadow-lg shadow-black/20">
          <CalendarDays className="size-6 text-brand-950" />
        </div>
        <div className="hidden text-xl leading-tight font-extrabold min-[1500px]:block">לוח לאיש חינוך</div>
      </div>

      <button
        type="button"
        onClick={() => openDialog({ type: 'event', date: today })}
        title="קביעה חדשה ביומן"
        className="mb-5 flex size-12 items-center justify-center gap-2 rounded-2xl bg-white font-bold text-brand-800 shadow-lg shadow-black/20 transition hover:bg-brand-50 min-[1500px]:size-auto min-[1500px]:py-3"
      >
        <Plus className="size-5" />
        <span className="hidden min-[1500px]:inline">קביעה חדשה</span>
      </button>

      <div className="space-y-1">
        {NAV.map(({ page: p, label, icon: Icon }) => (
          <button
            key={p}
            type="button"
            onClick={() => onNavigate(p)}
            aria-current={page === p ? 'page' : undefined}
            title={label}
            className={`relative flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2 text-[0.7rem] font-semibold transition min-[1500px]:flex-row min-[1500px]:gap-3 min-[1500px]:px-3 min-[1500px]:py-2.5 min-[1500px]:text-start min-[1500px]:text-base ${
              page === p ? 'bg-white/15 text-white' : 'text-brand-100 hover:bg-white/10'
            }`}
          >
            <Icon className="size-5 shrink-0" />
            <span className="leading-tight">{label}</span>
            {p === 'students' && pending > 0 && (
              <span
                title={`${pending} פגישות ממתינות לסיכום`}
                className="absolute end-1 top-1 flex min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-xs font-bold text-amber-950 min-[1500px]:static min-[1500px]:ms-auto min-[1500px]:text-sm"
              >
                {pending}
              </span>
            )}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => onNavigate('settings')}
        aria-current={page === 'settings' ? 'page' : undefined}
        title="הגדרות"
        className={`mt-auto flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2 text-[0.7rem] font-semibold transition min-[1500px]:mb-3 min-[1500px]:flex-row min-[1500px]:gap-3 min-[1500px]:px-3 min-[1500px]:py-2.5 min-[1500px]:text-base ${
          page === 'settings' ? 'bg-white/15 text-white' : 'text-brand-100 hover:bg-white/10'
        }`}
      >
        <Settings className="size-5 shrink-0" />
        <span className="leading-tight">הגדרות</span>
      </button>

      <div className="hidden rounded-2xl bg-white/10 p-4 min-[1500px]:block">
        <div className="text-sm text-brand-200">היום, יום {WEEKDAYS_HE[fromISO(today).getDay()]}</div>
        <div className="text-2xl font-extrabold">
          {hebrewNumber(hd.getDate())} {hebrewMonthName(hd.getMonth(), hd.getFullYear())}
        </div>
        <div className="text-brand-100">{hebrewNumber(hd.getFullYear())}</div>
        <div className="mt-1 text-sm text-brand-200">{formatGregorian(today)}</div>
        {holidays.length > 0 && (
          <div className="mt-2 space-y-0.5 border-t border-white/15 pt-2 text-sm font-semibold text-leaf-200">
            {holidays.map((h) => (
              <div key={h.title}>{h.title}</div>
            ))}
          </div>
        )}
      </div>
    </nav>
  )
}
