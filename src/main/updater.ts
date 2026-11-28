import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateStatus } from '@shared/types'

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000

/**
 * Checks GitHub releases (see `publish` in electron-builder.yml) for a newer
 * version, downloads it in the background and installs it when the app quits —
 * typically when the laptop restarts or shuts down. Settings has an
 * "install now" button too. Does nothing when running from source.
 */
export class Updater {
  private state: UpdateStatus['state'] = app.isPackaged ? 'idle' : 'dev'
  private newVersion: string | null = null
  private checkedAt: string | null = null

  constructor(private readonly beforeInstall: () => void) {}

  start(): void {
    if (!app.isPackaged) return
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.on('checking-for-update', () => {
      if (this.state !== 'ready') this.state = 'checking'
    })
    autoUpdater.on('update-available', () => {
      if (this.state !== 'ready') this.state = 'downloading'
    })
    autoUpdater.on('update-not-available', () => {
      if (this.state !== 'ready') this.state = 'idle'
      this.checkedAt = new Date().toISOString()
    })
    autoUpdater.on('update-downloaded', (info) => {
      this.state = 'ready'
      this.newVersion = info.version
      this.checkedAt = new Date().toISOString()
    })
    autoUpdater.on('error', (err) => {
      // E.g. offline, or the releases repository doesn't exist yet. Try again later.
      console.warn('update check failed:', err?.message ?? err)
      if (this.state !== 'ready') this.state = 'error'
      this.checkedAt = new Date().toISOString()
    })
    this.check()
    setInterval(() => this.check(), CHECK_EVERY_MS)
  }

  check(): void {
    if (!app.isPackaged) return
    autoUpdater.checkForUpdates().catch(() => {
      /* reported through the 'error' event */
    })
  }

  status(): UpdateStatus {
    return {
      currentVersion: app.getVersion(),
      state: this.state,
      newVersion: this.newVersion,
      checkedAt: this.checkedAt
    }
  }

  installNow(): void {
    if (this.state !== 'ready') return
    this.beforeInstall()
    // Silent install, then start the new version.
    autoUpdater.quitAndInstall(true, true)
  }
}
