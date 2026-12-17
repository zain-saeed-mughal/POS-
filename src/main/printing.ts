import { BrowserWindow } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Printer } from '@shared/types'
import { AppError, fail } from './errors'

const PRINT_TIMEOUT_MS = 20_000
const MM_PER_PX = 25.4 / 96
let queue: Promise<unknown> = Promise.resolve()
let pdfCount = 0

/** One job at a time, so a receipt and a shift slip never interleave. */
export function printHtml(html: string, opts: { printer: string; widthMm: 58 | 80 }): Promise<void> {
  const job = queue.then(() => printNow(html, opts))
  queue = job.catch(() => undefined)
  return job
}

async function printNow(html: string, { printer, widthMm }: { printer: string; widthMm: 58 | 80 }): Promise<void> {
  const win = new BrowserWindow({ show: false, width: 400, height: 800, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } })
  try {
    await win.loadURL(`data:text/html;charset=utf-8;base64,${Buffer.from(html, 'utf8').toString('base64')}`)
    const px = (await win.webContents.executeJavaScript('Math.ceil(document.body.getBoundingClientRect().height)')) as number
    const heightMm = Math.max(40, px * MM_PER_PX + 4)

    // Test hook: write the slip as a PDF of the same paper size instead of printing it.
    const pdfDir = process.env.POS_PRINT_TO_PDF
    if (pdfDir) {
      const pdf = await win.webContents.printToPDF({ printBackground: true, pageSize: { width: widthMm / 25.4, height: heightMm / 25.4 }, margins: { top: 0, bottom: 0, left: 0, right: 0 } })
      writeFileSync(join(pdfDir, `slip-${++pdfCount}.pdf`), pdf)
      return
    }

    const available = await win.webContents.getPrintersAsync()
    if (!available.length) fail('err.noPrinter')
    if (printer && !available.some((p) => p.name === printer)) fail('err.printFailed', { why: `“${printer}” is not connected` })
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new AppError('err.printFailed', { why: 'the printer did not answer' })), PRINT_TIMEOUT_MS)
      win.webContents.print(
        { silent: true, deviceName: printer || undefined, printBackground: true, margins: { marginType: 'none' }, pageSize: { width: widthMm * 1000, height: Math.round(heightMm * 1000) } },
        (ok, why) => { clearTimeout(timer); if (ok) resolve(); else reject(new AppError('err.printFailed', { why })) }
      )
    })
  } finally {
    win.destroy()
  }
}

export async function listPrinters(win: BrowserWindow): Promise<Printer[]> {
  return (await win.webContents.getPrintersAsync()).map((p) => ({ name: p.name, displayName: p.displayName || p.name, isDefault: !!(p as { isDefault?: boolean }).isDefault }))
}
