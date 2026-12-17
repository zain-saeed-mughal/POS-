import { app, BrowserWindow, dialog, ipcMain, Menu, session as electronSession } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as XLSX from 'xlsx'
import { karachiStamp } from '@shared/format'
import type { Channel, ExportInput, In } from '@shared/types'
import { Session, type Ctx, type Host } from './context'
import { openDatabase } from './db'
import { fail } from './errors'
import { dispatch } from './handlers'
import { createLogger } from './logger'
import { listPrinters, printHtml } from './printing'
import { autoBackup, dailyBackup } from './services/backup'

const HOUR_MS = 3_600_000
const BACKUP_ON_EXIT_LIMIT_MS = 20_000
const devUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL

let win: BrowserWindow | null = null
let quitting = false

app.commandLine.appendSwitch('lang', 'en-GB') // date fields show day before month

if (!app.requestSingleInstanceLock()) app.quit()
else void app.whenReady().then(start)

function start(): void {
  const dataDir = app.getPath('userData')
  const log = createLogger(join(dataDir, 'logs'))
  process.on('uncaughtException', (e) => log('error', 'Uncaught exception', e))
  process.on('unhandledRejection', (e) => log('error', 'Unhandled rejection', e))

  let db: Ctx['db']
  try {
    db = openDatabase(join(dataDir, 'pos.db'))
  } catch (err) {
    log('error', 'Could not open the database', err)
    dialog.showErrorBox('Dollar Store POS', `The database could not be opened.\n\nYour data file: ${join(dataDir, 'pos.db')}\nDetails are in the logs folder beside it. The README explains how to restore a backup.`)
    app.exit(1)
    return
  }

  const main = (): BrowserWindow => win ?? fail('err.unexpected')
  const pick = async (o: Electron.OpenDialogOptions): Promise<string | null> => (await dialog.showOpenDialog(main(), o)).filePaths[0] ?? null
  const host: Host = {
    isDev: !app.isPackaged, version: app.getVersion(), dataDir,
    setKiosk: (on) => { if (win && win.isKiosk() !== on) win.setKiosk(on) },
    pickImage: () => pick({ properties: ['openFile'], filters: [{ name: 'Image', extensions: ['png', 'jpg', 'jpeg'] }] }),
    pickFolder: () => pick({ properties: ['openDirectory', 'createDirectory'] }),
    pickBackupFile: () => pick({ properties: ['openFile'], filters: [{ name: 'POS backup', extensions: ['db'] }] }),
    saveExcel: (i) => saveExcel(main(), i),
    printHtml, printers: () => listPrinters(main()),
    relaunch: () => {
      quitting = true // the database is already closed, so skip the backup on exit
      setTimeout(() => { app.relaunch(); app.exit(0) }, 300)
    }
  }
  const ctx: Ctx = { db, session: new Session(() => db), host, now: () => karachiStamp(), log }

  // The app never needs the network: refuse every request that is not local.
  electronSession.defaultSession.webRequest.onBeforeRequest((d, cb) => {
    const local = /^(file|data|blob|devtools|chrome-extension):/.test(d.url) || (!!devUrl && new URL(d.url).host === new URL(devUrl).host)
    cb({ cancel: !local })
  })
  electronSession.defaultSession.setPermissionRequestHandler((_wc, _p, cb) => cb(false))

  ipcMain.handle('pos', (e, channel: Channel, input: In<Channel>) => {
    if (!win || e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame) return { ok: false, error: { key: 'err.forbidden' } }
    return dispatch(ctx, channel, input)
  })

  const daily = (): void => { if (!quitting) void dailyBackup(ctx).catch(() => undefined) } // already logged and shown on the dashboard
  setTimeout(daily, 5000)
  setInterval(daily, HOUR_MS)

  app.on('before-quit', (e) => {
    if (quitting) return
    e.preventDefault()
    quitting = true
    const limit = new Promise((r) => setTimeout(r, BACKUP_ON_EXIT_LIMIT_MS))
    void Promise.race([autoBackup(ctx).catch(() => undefined), limit]).finally(() => { db.close(); app.exit(0) })
  })
  app.on('window-all-closed', () => app.quit())
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })

  Menu.setApplicationMenu(null)
  createWindow()
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1366, height: 768, minWidth: 1024, minHeight: 680, show: false, backgroundColor: '#eef1f4', title: 'Dollar Store POS',
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false }
  })
  win.once('ready-to-show', () => { win?.maximize(); win?.show() })
  win.on('closed', () => { win = null })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  if (devUrl) {
    win.webContents.on('before-input-event', (_e, i) => { if (i.type === 'keyDown' && i.key === 'F12') win?.webContents.toggleDevTools() })
    void win.loadURL(devUrl)
  } else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

async function saveExcel(parent: BrowserWindow, input: ExportInput): Promise<string | null> {
  const name = `${input.filename.replace(/[^\w -]/g, '')}.xlsx`
  const { filePath } = await dialog.showSaveDialog(parent, { defaultPath: join(app.getPath('documents'), name), filters: [{ name: 'Excel', extensions: ['xlsx'] }] })
  if (!filePath) return null
  const book = XLSX.utils.book_new()
  for (const s of input.sheets) {
    const sheet = XLSX.utils.aoa_to_sheet(s.rows)
    const cols = Math.max(0, ...s.rows.map((r) => r.length))
    sheet['!cols'] = Array.from({ length: cols }, (_, c) => ({ wch: Math.min(50, Math.max(10, ...s.rows.map((r) => String(r[c] ?? '').length + 2))) }))
    XLSX.utils.book_append_sheet(book, sheet, s.name.slice(0, 31))
  }
  try { writeFileSync(filePath, XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer) } catch { fail('err.excel') }
  return filePath
}
