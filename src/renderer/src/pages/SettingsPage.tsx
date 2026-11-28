import { useEffect, useState, type ReactNode } from 'react'
import { BellRing, CalendarClock, DatabaseBackup, FolderOpen, Power, RefreshCw, Sunrise } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { Button, ErrorNote } from '@/components/ui'
import { formatGregorian, toISO } from '@shared/dates'
import type { AppSettings, BackupStatus, UpdateStatus } from '@shared/types'

type View = AppSettings & { canOpenAtLogin: boolean }

function Row({ icon, title, hint, children }: { icon: ReactNode; title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4 border-b border-line py-4 last:border-b-0">
      <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{title}</div>
        {hint && <div className="text-sm text-muted">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-14 rounded-full transition disabled:opacity-40 ${checked ? 'bg-brand-600' : 'bg-line-strong'}`}
    >
      <span className={`absolute top-1 size-6 rounded-full bg-white shadow transition-all ${checked ? 'start-7' : 'start-1'}`} />
    </button>
  )
}

export function SettingsPage() {
  const [settings, setSettings] = useState<View | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tested, setTested] = useState(false)
  const [backup, setBackup] = useState<BackupStatus | null>(null)
  const [backingUp, setBackingUp] = useState(false)
  const [updates, setUpdates] = useState<UpdateStatus | null>(null)

  useEffect(() => {
    api.settings.get().then(setSettings).catch((e) => setError(errorMessage(e)))
    api.backup.status().then(setBackup).catch((e) => setError(errorMessage(e)))
    api.updates.status().then(setUpdates).catch(() => {})
  }, [])

  const backupAction = async (fn: () => Promise<BackupStatus>) => {
    setBackingUp(true)
    try {
      setBackup(await fn())
      setError(null)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBackingUp(false)
    }
  }

  const update = async (patch: Partial<AppSettings>) => {
    try {
      setSettings(await api.settings.update(patch))
      setError(null)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const test = async () => {
    try {
      await api.settings.testNotification()
      setTested(true)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <div className="scroll-thin h-full overflow-y-auto p-5">
      <div className="mx-auto max-w-3xl space-y-5">
        <h1 className="text-[1.9rem] font-extrabold text-brand-900">הגדרות</h1>
        <ErrorNote message={error} />

        {settings && (
          <>
            <section className="rounded-3xl border border-line bg-white px-5 shadow-sm">
              <h2 className="pt-4 text-lg font-bold text-brand-900">תזכורות</h2>
              <Row icon={<CalendarClock className="size-5" />} title="תזכורת לפני פגישה" hint="הודעה קופצת לפני שפגישה מתחילה">
                <select
                  className="field w-44"
                  value={settings.remindBeforeMinutes}
                  onChange={(e) => void update({ remindBeforeMinutes: Number(e.target.value) })}
                >
                  <option value={0}>ללא</option>
                  <option value={5}>5 דקות לפני</option>
                  <option value={10}>10 דקות לפני</option>
                  <option value={15}>רבע שעה לפני</option>
                  <option value={30}>חצי שעה לפני</option>
                  <option value={60}>שעה לפני</option>
                </select>
              </Row>
              <Row icon={<BellRing className="size-5" />} title="בקשת סיכום אחרי פגישה עם תלמיד" hint="כשהפגישה מסתיימת, הודעה שפותחת את חלון הסיכום">
                <Toggle
                  label="בקשת סיכום אחרי פגישה עם תלמיד"
                  checked={settings.notifyAfterStudentMeeting}
                  onChange={(v) => void update({ notifyAfterStudentMeeting: v })}
                />
              </Row>
              <Row icon={<Sunrise className="size-5" />} title="סיכום בוקר" hint="פעם ביום: מה מחכה היום. גם תזכורות לימי הולדת מגיעות מהשעה הזו.">
                <div className="flex items-center gap-3">
                  <input
                    type="time"
                    className="field w-32"
                    value={settings.morningTime}
                    disabled={!settings.morningSummary}
                    onChange={(e) => e.target.value && void update({ morningTime: e.target.value })}
                  />
                  <Toggle label="סיכום בוקר" checked={settings.morningSummary} onChange={(v) => void update({ morningSummary: v })} />
                </div>
              </Row>
              <div className="flex flex-wrap items-center gap-3 py-4">
                <Button onClick={test}>שליחת התראת בדיקה</Button>
                {tested && (
                  <span className="text-sm text-muted">
                    לא הופיעה הודעה בפינת המסך? צריך לבדוק בהגדרות Windows שההתראות מופעלות ושמצב "נא לא להפריע" כבוי.
                  </span>
                )}
              </div>
            </section>

            {backup && (
              <section className="rounded-3xl border border-line bg-white px-5 shadow-sm">
                <h2 className="pt-4 text-lg font-bold text-brand-900">גיבוי</h2>
                <Row
                  icon={<DatabaseBackup className="size-5" />}
                  title="גיבוי יומי"
                  hint="פעם ביום נשמר עותק של כל המידע. נשמרים 30 העותקים האחרונים."
                >
                  <Toggle
                    label="גיבוי יומי"
                    checked={settings.backupEnabled}
                    onChange={async (v) => {
                      await update({ backupEnabled: v })
                      setBackup(await api.backup.status())
                    }}
                  />
                </Row>
                <div className="space-y-3 py-4">
                  <div className="rounded-2xl bg-canvas px-4 py-3">
                    <div className="text-sm text-muted">
                      {backup.location === 'drive'
                        ? 'התיקייה נמצאת ב-Google Drive ומסונכרנת לענן:'
                        : backup.location === 'custom'
                          ? 'תיקייה שנבחרה:'
                          : 'התיקייה נמצאת במחשב, בתיקיית "מסמכים":'}
                    </div>
                    {/* Each path segment is isolated so Hebrew folder names don't scramble the order. */}
                    <div dir="ltr" className="truncate text-end font-semibold">
                      {backup.dir.split('\\').map((part, i) => (
                        <span key={i}>
                          {i > 0 && '\\'}
                          <bdi>{part}</bdi>
                        </span>
                      ))}
                    </div>
                    <div className={`mt-1 text-sm ${backup.error ? 'font-semibold text-red-700' : 'text-muted'}`}>
                      {backup.error
                        ? `הגיבוי האחרון נכשל: ${backup.error}`
                        : backup.lastBackupAt
                          ? `גיבוי אחרון: ${formatGregorian(toISO(new Date(backup.lastBackupAt)))}, ${new Date(backup.lastBackupAt).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })} · ${backup.copies} עותקים`
                          : 'עוד לא נשמר גיבוי.'}
                    </div>
                    {backup.location === 'documents' && (
                      <div className="mt-1 text-sm text-amber-800">
                        כדאי להתקין את Google Drive למחשב: הגיבויים יעברו אליו לבד ויישמרו גם בענן.
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="primary" disabled={backingUp} onClick={() => void backupAction(() => api.backup.runNow())}>
                      {backingUp ? 'שומר…' : 'גיבוי עכשיו'}
                    </Button>
                    <Button onClick={() => void api.backup.openFolder()}>
                      <FolderOpen className="size-4" />
                      פתיחת התיקייה
                    </Button>
                    <Button onClick={() => void backupAction(() => api.backup.chooseFolder())}>בחירת תיקייה אחרת</Button>
                    {backup.location === 'custom' && (
                      <Button
                        variant="ghost"
                        onClick={async () => {
                          await update({ backupDir: '' })
                          setBackup(await api.backup.status())
                        }}
                      >
                        חזרה לבחירה אוטומטית
                      </Button>
                    )}
                  </div>
                </div>
              </section>
            )}

            <section className="rounded-3xl border border-line bg-white px-5 shadow-sm">
              <h2 className="pt-4 text-lg font-bold text-brand-900">הפעלה</h2>
              <Row
                icon={<Power className="size-5" />}
                title="פתיחת הלוח עם הדלקת המחשב"
                hint={settings.canOpenAtLogin ? 'הלוח ייפתח על מסך "היום שלי"' : 'זמין רק בתוכנה המותקנת (לא בגרסת הפיתוח)'}
              >
                <Toggle
                  label="פתיחת הלוח עם הדלקת המחשב"
                  checked={settings.openAtLogin}
                  disabled={!settings.canOpenAtLogin}
                  onChange={(v) => void update({ openAtLogin: v })}
                />
              </Row>
              <p className="pb-4 text-sm text-muted">
                סגירת החלון לא עוצרת את התזכורות. הלוח ממשיך לפעול ליד השעון, ולחיצה על הסמל שלו פותחת אותו שוב. כדי לצאת לגמרי: לחיצה ימנית על הסמל ואז "יציאה".
              </p>
            </section>

            {updates && (
              <section className="rounded-3xl border border-line bg-white px-5 shadow-sm">
                <Row
                  icon={<RefreshCw className="size-5" />}
                  title={`גרסה ${updates.currentVersion}`}
                  hint={
                    updates.state === 'dev'
                      ? 'גרסת פיתוח: עדכונים אוטומטיים פועלים רק בתוכנה המותקנת.'
                      : updates.state === 'ready'
                        ? `גרסה ${updates.newVersion} הורדה ותותקן בפעם הבאה שהמחשב יופעל מחדש.`
                        : updates.state === 'downloading'
                          ? 'מוריד גרסה חדשה…'
                          : updates.state === 'checking'
                            ? 'בודק אם יש גרסה חדשה…'
                            : updates.state === 'error'
                              ? 'לא ניתן היה לבדוק עדכונים כרגע. ננסה שוב מאוחר יותר.'
                              : 'התוכנה מעודכנת.'
                  }
                >
                  {updates.state === 'ready' && (
                    <Button variant="primary" onClick={() => void api.updates.installNow()}>
                      התקנה עכשיו
                    </Button>
                  )}
                </Row>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  )
}
