import { appendFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { karachiStamp } from '@shared/format'

/** One log file per day in userData/logs; the newest 30 are kept. */
export function createLogger(dir: string): (level: 'info' | 'error', message: string, err?: unknown) => void {
  mkdirSync(dir, { recursive: true })
  for (const old of readdirSync(dir).filter((f) => f.endsWith('.log')).sort().slice(0, -30)) rmSync(join(dir, old), { force: true })
  return (level, message, err) => {
    const now = karachiStamp()
    const detail = err instanceof Error ? `\n${err.stack ?? err.message}` : err === undefined ? '' : `\n${String(err)}`
    try { appendFileSync(join(dir, `pos-${now.slice(0, 10)}.log`), `${now} [${level}] ${message}${detail}\n`) } catch { /* logging must never stop a sale */ }
  }
}
