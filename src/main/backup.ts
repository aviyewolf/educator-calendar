import { app, dialog, shell, type BrowserWindow } from 'electron'
import type { DatabaseSync } from 'node:sqlite'
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { toISO } from '@shared/dates'
import type { BackupStatus } from '@shared/types'
import { quote } from './db'
import type { Repository } from './repo'

export const BACKUP_FOLDER_NAME = 'לוח לאיש חינוך - גיבויים'
/** How many daily copies to keep. */
const KEEP = 30
const FILE_PATTERN = /^educator-calendar-\d{4}-\d{2}-\d{2}\.db$/

/** The "My Drive" folder of Google Drive for desktop, if it is installed. */
function findGoogleDrive(): string | null {
  const names = ['My Drive', 'האחסון שלי']
  for (const letter of 'GHIJKLMNOPQRSTUVWXYZDEF') {
    for (const name of names) {
      const p = `${letter}:\\${name}`
      if (existsSync(p)) return p
    }
  }
  for (const name of names) {
    const p = join(homedir(), 'Google Drive', name)
    if (existsSync(p)) return p
  }
  return null
}

/**
 * Keeps a plain daily copy of the database (one file per day, last 30 kept).
 * When Google Drive for desktop is installed the copies land in Drive and are
 * synced to the cloud automatically.
 */
export class Backup {
  private lastError: string | null = null

  constructor(
    private readonly db: DatabaseSync,
    private readonly repo: Repository
  ) {}

  private target(): { dir: string; location: BackupStatus['location'] } {
    const custom = this.repo.getSettings().backupDir
    if (custom) return { dir: custom, location: 'custom' }
    const drive = findGoogleDrive()
    if (drive) return { dir: join(drive, BACKUP_FOLDER_NAME), location: 'drive' }
    return { dir: join(app.getPath('documents'), BACKUP_FOLDER_NAME), location: 'documents' }
  }

  private copies(dir: string): string[] {
    if (!existsSync(dir)) return []
    return readdirSync(dir)
      .filter((f) => FILE_PATTERN.test(f))
      .sort()
      .reverse()
  }

  status(): BackupStatus {
    const { dir, location } = this.target()
    const copies = this.copies(dir)
    let lastBackupAt: string | null = null
    if (copies.length) {
      try {
        lastBackupAt = statSync(join(dir, copies[0])).mtime.toISOString()
      } catch {
        /* ignore */
      }
    }
    return {
      enabled: this.repo.getSettings().backupEnabled,
      dir,
      location,
      lastBackupAt,
      copies: copies.length,
      error: this.lastError
    }
  }

  /** Make today's copy if it doesn't exist yet. */
  runIfDue(): void {
    if (!this.repo.getSettings().backupEnabled) return
    const { dir } = this.target()
    if (existsSync(join(dir, `educator-calendar-${toISO(new Date())}.db`))) return
    this.run()
  }

  /** Write today's copy now (replacing an earlier one from today). */
  run(): BackupStatus {
    const { dir } = this.target()
    const file = join(dir, `educator-calendar-${toISO(new Date())}.db`)
    // Write to a temporary file first, so a half-written copy never appears in the folder.
    const tmp = join(app.getPath('temp'), `educator-calendar-backup-${process.pid}.db`)
    try {
      mkdirSync(dir, { recursive: true })
      if (existsSync(tmp)) unlinkSync(tmp)
      this.db.exec(`VACUUM INTO ${quote(tmp)}`)
      copyFileSync(tmp, file)
      for (const old of this.copies(dir).slice(KEEP)) unlinkSync(join(dir, old))
      this.lastError = null
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err)
      console.error('backup failed', err)
    } finally {
      try {
        if (existsSync(tmp)) unlinkSync(tmp)
      } catch {
        /* ignore */
      }
    }
    return this.status()
  }

  async chooseFolder(win: BrowserWindow | null): Promise<BackupStatus> {
    const options = {
      title: 'בחירת תיקייה לגיבויים',
      defaultPath: this.target().dir,
      properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[]
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (!result.canceled && result.filePaths[0]) {
      this.repo.updateSettings({ backupDir: result.filePaths[0] })
      return this.run()
    }
    return this.status()
  }

  async openFolder(): Promise<void> {
    const { dir } = this.target()
    mkdirSync(dir, { recursive: true })
    await shell.openPath(dir)
  }
}
