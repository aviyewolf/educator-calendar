import { Notification, powerMonitor } from 'electron'
import { addDays, toISO } from '@shared/dates'
import { planNotifications, type PlannedNotification } from '@shared/reminders'
import { PENDING_LOOKBACK_DAYS } from '@shared/sessions'
import type { AppCommand } from '@shared/types'
import type { Repository } from './repo'

const TICK_MS = 30_000

/**
 * Runs in the main process, so reminders keep coming while the window is
 * closed to the tray. Every tick it asks planNotifications() what is due and
 * records what it showed, so nothing repeats — even across restarts.
 */
export class Notifier {
  private timer: NodeJS.Timeout | null = null
  /** Keep references until closed, or Windows click handlers can be garbage-collected. */
  private readonly live = new Set<Notification>()
  private readonly dryRun = !!process.env.CALENDAR_NOTIFY_DRYRUN

  constructor(
    private readonly repo: Repository,
    private readonly onCommand: (cmd: AppCommand) => void,
    private readonly iconPath: string
  ) {}

  start(): void {
    this.repo.pruneNotificationLog(120)
    this.tick()
    this.timer = setInterval(() => this.tick(), TICK_MS)
    // Catch up straight away when the laptop wakes up or is unlocked.
    powerMonitor.on('resume', () => this.tick())
    powerMonitor.on('unlock-screen', () => this.tick())
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
  }

  tick(): void {
    try {
      const now = new Date()
      const today = toISO(now)
      const from = addDays(today, -PENDING_LOOKBACK_DAYS)
      const due = planNotifications({
        now,
        settings: this.repo.getSettings(),
        todayEvents: this.repo.listEventsInRange(today, today),
        studentMeetings: this.repo.listStudentMeetingsSince(from),
        notes: this.repo.listSessionsInRange(from, today),
        fixedDates: this.repo.listFixedDates(),
        tasks: this.repo.listTasks(),
        studentNames: new Map(this.repo.listStudents().map((s) => [s.id, s.name])),
        wasSent: (key) => this.repo.wasNotified(key)
      })
      for (const n of due) {
        this.show(n)
        this.repo.markNotified(n.keys)
      }
    } catch (err) {
      console.error('notifier tick failed', err)
    }
  }

  show(n: Pick<PlannedNotification, 'title' | 'body'> & { command?: AppCommand }): void {
    if (this.dryRun) {
      console.log('[notify]', JSON.stringify(n))
      return
    }
    if (!Notification.isSupported()) return
    const notification = new Notification({ title: n.title, body: n.body, icon: this.iconPath })
    this.live.add(notification)
    notification.on('click', () => {
      if (n.command) this.onCommand(n.command)
    })
    notification.on('close', () => this.live.delete(notification))
    notification.show()
  }

  /** Shows a sample so the user can confirm Windows lets notifications through. */
  showTest(): void {
    this.show({
      title: 'כך תיראה תזכורת',
      body: 'אם רואים את ההודעה הזו, ההתראות עובדות. לחיצה עליה פותחת את הלוח.',
      command: { kind: 'today' }
    })
  }

  /** Shown once, the first time the window is closed to the tray. */
  showTrayHintOnce(): void {
    if (this.repo.wasNotified('hint:tray')) return
    this.repo.markNotified(['hint:tray'])
    this.show({
      title: 'הלוח ממשיך לפעול ברקע',
      body: 'התזכורות ימשיכו להגיע. כדי לפתוח שוב, לוחצים על סמל הלוח ליד השעון.',
      command: { kind: 'today' }
    })
  }
}
