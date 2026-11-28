import { app, BrowserWindow, Menu, nativeImage, powerMonitor, shell, Tray } from 'electron'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { CHANNELS } from '@shared/api'
import type { AppCommand, AppSettings } from '@shared/types'
import { parseSettingsPatch } from '@shared/validate'
import { openDatabase } from './db'
import { Repository } from './repo'
import { registerIpc, trustedHandle } from './ipc'
import { Notifier } from './notifier'
import { Backup } from './backup'
import { Updater } from './updater'

// Hebrew UI for built-in controls (time pickers, context menus, spellcheck…).
app.commandLine.appendSwitch('lang', 'he')

const screenshotMode = !!process.env.CALENDAR_SCREENSHOT

// Automated screenshot runs must never block on an error dialog.
if (screenshotMode) {
  process.on('uncaughtException', (err) => {
    console.error(err)
    app.exit(1)
  })
}

const isDev = !app.isPackaged && !!process.env.ELECTRON_RENDERER_URL
const rendererFile = join(__dirname, '../renderer/index.html')
const resource = (name: string): string => join(app.getAppPath(), 'resources', name)
/** Started with --hidden: stay in the tray until needed. */
const startHidden = process.argv.includes('--hidden')

function isTrustedUrl(url: string): boolean {
  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    return url.startsWith(process.env.ELECTRON_RENDERER_URL)
  }
  return url.startsWith(pathToFileURL(rendererFile).href)
}

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let notifier: Notifier | null = null

// Commands for the window (e.g. "open the summary for this meeting"). Until the
// page has loaded and subscribed, they wait here.
let rendererReady = false
let queuedCommand: AppCommand | null = null

function sendCommand(cmd: AppCommand): void {
  showWindow()
  if (rendererReady && mainWindow) mainWindow.webContents.send(CHANNELS.appCommand, cmd)
  else queuedCommand = cmd
}

function showWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow(true)
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  if (!mainWindow.isVisible()) mainWindow.show()
  mainWindow.focus()
}

function createWindow(show: boolean): void {
  rendererReady = false
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: '#f4faf8',
    title: 'לוח לאיש חינוך',
    icon: resource('icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      spellcheck: false
    }
  })

  const win = mainWindow
  win.once('ready-to-show', () => {
    // In screenshot mode the window stays hidden so it doesn't pop up on screen.
    if (screenshotMode || !show) return
    win.maximize()
    win.show()
  })

  // Closing the window keeps the app running in the tray so reminders still arrive.
  win.on('close', (event) => {
    if (quitting || screenshotMode || !tray) return
    event.preventDefault()
    win.hide()
    notifier?.showTrayHintOnce()
  })

  win.webContents.on('did-start-loading', () => {
    rendererReady = false
  })

  // Never open other pages inside the app; external links go to the browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (!isTrustedUrl(url)) event.preventDefault()
  })

  if (isDev) {
    win.webContents.on('before-input-event', (_e, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools()
    })
  }

  // Development aid: CALENDAR_SCREENSHOT=<file.png> saves a screenshot after load and quits.
  const shotPath = process.env.CALENDAR_SCREENSHOT
  if (shotPath) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        const image = await win.webContents.capturePage()
        writeFileSync(shotPath, image.toPNG())
        quitting = true
        app.quit()
      }, Number(process.env.CALENDAR_SCREENSHOT_DELAY ?? 2500))
    })
  }

  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(rendererFile)
  }
}

function createTray(): void {
  tray = new Tray(nativeImage.createFromPath(resource('tray.png')))
  tray.setToolTip('לוח לאיש חינוך')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'פתיחת הלוח', click: () => showWindow() },
      { label: 'היום שלי', click: () => sendCommand({ kind: 'today' }) },
      { type: 'separator' },
      {
        label: 'יציאה (התזכורות ייפסקו)',
        click: () => {
          quitting = true
          app.quit()
        }
      }
    ])
  )
  tray.on('click', () => showWindow())
}

/** Starting with Windows only makes sense for the installed app, not a development build. */
const canOpenAtLogin = app.isPackaged

function applyLoginItem(settings: AppSettings): void {
  if (!canOpenAtLogin) return
  // The window opens on the "today" screen when Windows starts.
  app.setLoginItemSettings({ openAtLogin: settings.openAtLogin })
}

// Test runs with their own database (CALENDAR_DB) also get their own profile folder,
// so they never touch — or get blocked by — the real copy that may be open.
if (process.env.CALENDAR_DB) {
  app.setPath('userData', `${process.env.CALENDAR_DB}.profile`)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  // Opening the app again (or clicking a notification after it was closed) shows the existing window.
  app.on('second-instance', () => showWindow())

  // Needed on Windows for notifications to show the app's name and respond to clicks.
  app.setAppUserModelId(app.isPackaged ? 'com.educatorcalendar.app' : process.execPath)

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    const dbFile = process.env.CALENDAR_DB ?? join(app.getPath('userData'), 'educator-calendar.db')
    const db = openDatabase(dbFile)
    const repo = new Repository(db)
    const handle = trustedHandle(isTrustedUrl)
    registerIpc(repo, handle)

    notifier = new Notifier(repo, sendCommand, resource('icon.png'))

    const settingsView = () => ({ ...repo.getSettings(), canOpenAtLogin })
    handle(CHANNELS.settingsGet, () => settingsView())
    handle(CHANNELS.settingsUpdate, (patch) => {
      const parsed = parseSettingsPatch(patch)
      const settings = repo.updateSettings(parsed)
      if (parsed.openAtLogin !== undefined) applyLoginItem(settings)
      notifier?.tick()
      return settingsView()
    })
    handle(CHANNELS.settingsTest, () => notifier?.showTest())
    // Daily copy of the database: shortly after start, then checked every half hour and on wake-up.
    const backup = new Backup(db, repo)
    handle(CHANNELS.backupStatus, () => backup.status())
    handle(CHANNELS.backupRun, () => backup.run())
    handle(CHANNELS.backupChoose, () => backup.chooseFolder(mainWindow))
    handle(CHANNELS.backupOpen, () => backup.openFolder())
    // Development aid: CALENDAR_BACKUP_TEST=1 makes one copy immediately and prints the result.
    if (process.env.CALENDAR_BACKUP_TEST) console.log('[backup]', JSON.stringify(backup.run()))
    if (!screenshotMode) {
      setTimeout(() => backup.runIfDue(), 20_000)
      setInterval(() => backup.runIfDue(), 30 * 60_000)
      powerMonitor.on('resume', () => backup.runIfDue())
    }

    const updater = new Updater(() => {
      quitting = true
    })
    handle(CHANNELS.updatesStatus, () => updater.status())
    handle(CHANNELS.updatesInstall, () => updater.installNow())
    if (!screenshotMode) updater.start()

    handle(CHANNELS.appTakeCommand, () => {
      rendererReady = true
      const cmd = queuedCommand
      queuedCommand = null
      return cmd
    })

    applyLoginItem(repo.getSettings())
    if (!screenshotMode) createTray()
    createWindow(!startHidden)
    if (!screenshotMode || process.env.CALENDAR_NOTIFY_DRYRUN) notifier.start()

    app.on('before-quit', () => {
      quitting = true
      notifier?.stop()
      db.close()
    })
  })

  // With a tray icon the app keeps running when the window closes.
  app.on('window-all-closed', () => {
    if (!tray) app.quit()
  })
}
