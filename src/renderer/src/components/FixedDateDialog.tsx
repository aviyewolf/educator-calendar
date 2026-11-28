import { useMemo, useState } from 'react'
import { Trash2, Wand2 } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useDataVersion } from '@/lib/data'
import { addDays, formatGregorianShort, fromISO, GREG_MONTHS_HE, todayISO, WEEKDAYS_HE } from '@shared/dates'
import {
  formatHebrew,
  hebrewMonthsAnyYear,
  hebrewMonthsOfYear,
  hebrewNumber,
  isLeapYear,
  parseHebrewYear,
  toHDate
} from '@shared/hebrew'
import { describeYears, FIXED_KIND_LABELS, isValidHebrewDate, nextOccurrence } from '@shared/fixedDates'
import type { CalendarBasis, FixedDate, FixedDateInput, FixedDateKind } from '@shared/types'
import { Button, ConfirmDialog, ErrorNote, Field, Modal, Segmented } from './ui'

const REMIND_OPTIONS = [
  { value: 0, label: 'ללא תזכורת' },
  { value: 1, label: 'יום לפני' },
  { value: 3, label: '3 ימים לפני' },
  { value: 7, label: 'שבוע לפני' },
  { value: 14, label: 'שבועיים לפני' }
]

/** Adar is month 12 in a regular year but "Adar II" (13) is the equivalent when the year is unknown. */
function normalizeMonth(month: number, year: number | null): number {
  if (year === null) return month
  if (month === 13 && !isLeapYear(year)) return 12
  return month
}

export function FixedDateDialog({ fixed, onClose }: { fixed?: FixedDate; onClose: () => void }) {
  const { bump } = useDataVersion()
  const [title, setTitle] = useState(fixed?.title ?? '')
  const [kind, setKind] = useState<FixedDateKind>(fixed?.kind ?? 'birthday')
  const [basis, setBasis] = useState<CalendarBasis>(fixed?.basis ?? 'hebrew')
  const [day, setDay] = useState(fixed?.day ?? 1)
  const [month, setMonth] = useState(fixed?.month ?? (fixed?.basis === 'gregorian' ? 1 : 7))
  const [yearText, setYearText] = useState(
    fixed?.year ? (fixed.basis === 'hebrew' ? hebrewNumber(fixed.year) : String(fixed.year)) : ''
  )
  const [remind, setRemind] = useState(fixed?.remindDaysBefore ?? 0)
  const [notes, setNotes] = useState(fixed?.notes ?? '')
  const [convertFrom, setConvertFrom] = useState('')
  const [afterSunset, setAfterSunset] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const year: number | null = useMemo(() => {
    if (!yearText.trim()) return null
    if (basis === 'hebrew') return parseHebrewYear(yearText)
    const n = Number(yearText)
    return Number.isInteger(n) && n > 1800 && n < 2200 ? n : null
  }, [yearText, basis])
  const yearInvalid = yearText.trim() !== '' && year === null

  const hebrewMonths = year !== null && basis === 'hebrew' ? hebrewMonthsOfYear(year) : hebrewMonthsAnyYear()
  const effectiveMonth = basis === 'hebrew' ? normalizeMonth(month, year) : month

  const switchBasis = (b: CalendarBasis) => {
    setBasis(b)
    setDay(1)
    setMonth(b === 'hebrew' ? 7 : 1)
    setYearText('')
  }

  const convert = () => {
    if (!convertFrom) return
    const iso = afterSunset ? addDays(convertFrom, 1) : convertFrom
    const hd = toHDate(iso)
    setBasis('hebrew')
    setDay(hd.getDate())
    setMonth(hd.getMonth())
    setYearText(hebrewNumber(hd.getFullYear()))
  }

  const draft: FixedDateInput = {
    title: title || 'תאריך',
    kind,
    basis,
    day,
    month: effectiveMonth,
    year,
    remindDaysBefore: remind,
    notes
  }

  const dateValid =
    basis === 'hebrew'
      ? isValidHebrewDate(day, effectiveMonth, year)
      : day <= new Date(year ?? 2024, month, 0).getDate()

  const preview = useMemo(() => {
    if (!dateValid || yearInvalid) return null
    return nextOccurrence({ ...draft, id: 0, createdAt: '', updatedAt: '' }, todayISO())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, basis, day, effectiveMonth, year, dateValid, yearInvalid])

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const input = { ...draft, title }
      if (fixed) await api.fixedDates.update(fixed.id, input)
      else await api.fixedDates.create(input)
      bump()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!fixed) return
    try {
      await api.fixedDates.remove(fixed.id)
      bump()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const maxDay = basis === 'hebrew' ? 30 : 31

  return (
    <>
      <Modal
        title={fixed ? 'עריכת תאריך קבוע' : 'תאריך קבוע חדש'}
        onClose={onClose}
        footer={
          <>
            <Button variant="primary" onClick={save} disabled={saving || !title.trim() || !dateValid || yearInvalid}>
              שמירה
            </Button>
            <Button variant="ghost" onClick={onClose}>
              ביטול
            </Button>
            {fixed && (
              <Button variant="danger" className="ms-auto" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" />
                מחיקה
              </Button>
            )}
          </>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <Field label="שם">
            <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="למשל: יום הולדת לדני" maxLength={200} />
          </Field>

          <div>
            <span className="label">סוג</span>
            <Segmented
              value={kind}
              onChange={setKind}
              options={(Object.keys(FIXED_KIND_LABELS) as FixedDateKind[]).map((k) => ({ value: k, label: FIXED_KIND_LABELS[k] }))}
            />
          </div>

          <div>
            <span className="label">לפי איזה לוח?</span>
            <Segmented
              value={basis}
              onChange={switchBasis}
              options={[
                { value: 'hebrew', label: 'תאריך עברי' },
                { value: 'gregorian', label: 'תאריך לועזי' }
              ]}
            />
          </div>

          <div className="grid grid-cols-[6rem_1fr_9rem] gap-3">
            <Field label="יום">
              <select className="field" value={day} onChange={(e) => setDay(Number(e.target.value))}>
                {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {basis === 'hebrew' ? hebrewNumber(d) : d}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="חודש">
              <select className="field" value={effectiveMonth} onChange={(e) => setMonth(Number(e.target.value))}>
                {basis === 'hebrew'
                  ? hebrewMonths.map((m) => (
                      <option key={m.month} value={m.month}>
                        {m.name}
                      </option>
                    ))
                  : GREG_MONTHS_HE.map((name, i) => (
                      <option key={name} value={i + 1}>
                        {name}
                      </option>
                    ))}
              </select>
            </Field>
            <Field label="שנה (לא חובה)">
              <input
                className={`field ${yearInvalid ? 'border-red-400' : ''}`}
                value={yearText}
                onChange={(e) => setYearText(e.target.value)}
                placeholder={basis === 'hebrew' ? 'תש״מ' : '1980'}
                inputMode={basis === 'hebrew' ? 'text' : 'numeric'}
              />
            </Field>
          </div>
          {yearInvalid && <div className="text-sm text-red-700">השנה לא מובנת. אפשר לכתוב למשל תש״מ או 5740.</div>}
          {!dateValid && !yearInvalid && <div className="text-sm text-red-700">התאריך הזה לא קיים בשנה שנבחרה.</div>}

          {basis === 'hebrew' && (
            <details className="rounded-xl border border-line px-4 py-2.5">
              <summary className="flex cursor-pointer items-center gap-2 font-semibold text-brand-800">
                <Wand2 className="size-4" />
                יודעים רק את התאריך הלועזי? חישוב התאריך העברי
              </summary>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <input type="date" className="field w-48" value={convertFrom} onChange={(e) => setConvertFrom(e.target.value)} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-brand-600" checked={afterSunset} onChange={(e) => setAfterSunset(e.target.checked)} />
                  אחרי השקיעה
                </label>
                <Button onClick={convert} disabled={!convertFrom}>
                  חישוב
                </Button>
              </div>
            </details>
          )}

          {preview && (
            <div className="rounded-xl bg-amber-50 px-4 py-3 text-amber-950">
              <span className="font-semibold">הפעם הבאה: </span>
              יום {WEEKDAYS_HE[fromISO(preview.date).getDay()]}, {formatHebrew(preview.date)} ({formatGregorianShort(preview.date)})
              {preview.years !== null && <span className="font-semibold"> · {describeYears(kind, preview.years)}</span>}
            </div>
          )}

          <Field label="תזכורת" hint="התזכורות הקופצות יתווספו בשלב הבא.">
            <select className="field" value={remind} onChange={(e) => setRemind(Number(e.target.value))}>
              {REMIND_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="הערות">
            <textarea className="field min-h-20 resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
          </Field>
          <ErrorNote message={error} />
          <button type="submit" hidden />
        </form>
      </Modal>
      {confirmDelete && fixed && (
        <ConfirmDialog
          title="מחיקת תאריך קבוע"
          message={
            <>
              למחוק את <b>{fixed.title}</b>?
            </>
          }
          actions={[{ label: 'מחיקה', variant: 'danger', onClick: () => void remove() }]}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </>
  )
}
