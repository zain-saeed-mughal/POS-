import Database from 'better-sqlite3'
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { karachiStamp } from '@shared/format'
import type { BackupFile, BackupStatus } from '@shared/types'
import type { Ctx } from '../context'
import { currentVersion, openDatabase, SCHEMA_VERSION, type DB } from '../db'
import { fail } from '../errors'
import { getSettings } from './settings'

const NAME = /^pos-backup-\d{4}-\d{2}-\d{2}_\d{4}(\d{2})?\.db$/
const KEEP = 30
let lastError: string | null = null

export const backupFolder = (ctx: Ctx): string => getSettings(ctx.db).backup_folder || join(ctx.host.dataDir, 'backups')

export function listBackups(folder: string): BackupFile[] {
  if (!existsSync(folder)) return []
  return readdirSync(folder).filter((n) => NAME.test(n)).sort().reverse().map((name) => {
    const path = join(folder, name)
    const st = statSync(path)
    return { path, name, size: st.size, modified: karachiStamp(st.mtime) }
  })
}

/** Uses SQLite's online backup, then renames, so a half-written file never looks like a good backup. */
export async function backupTo(ctx: Ctx, folder: string): Promise<string> {
  const now = ctx.now()
  const base = join(folder, `pos-backup-${now.slice(0, 10)}_${now.slice(11, 13)}${now.slice(14, 16)}`)
  // A second backup in the same minute gets seconds in its name: never replace an existing backup.
  const path = existsSync(`${base}.db`) ? `${base}${now.slice(17, 19)}.db` : `${base}.db`
  const tmp = `${path}.part`
  try {
    mkdirSync(folder, { recursive: true })
    await ctx.db.backup(tmp)
    renameSync(tmp, path)
  } catch (err) {
    rmSync(tmp, { force: true })
    ctx.log('error', `Backup to ${folder} failed`, err)
    return fail('err.backupFailed', { folder })
  }
  return path
}

export async function autoBackup(ctx: Ctx): Promise<void> {
  if (!getSettings(ctx.db).auto_backup) return
  const folder = backupFolder(ctx)
  try {
    const path = await backupTo(ctx, folder)
    for (const old of listBackups(folder).slice(KEEP)) rmSync(old.path, { force: true })
    lastError = null
    ctx.log('info', `Backup saved: ${path}`)
  } catch (err) {
    lastError = folder
    throw err
  }
}

/** Runs the once-a-day backup when today has none yet. */
export async function dailyBackup(ctx: Ctx): Promise<void> {
  const today = ctx.now().slice(0, 10)
  if (!listBackups(backupFolder(ctx)).some((b) => b.name.includes(today))) await autoBackup(ctx)
}

export function status(ctx: Ctx): BackupStatus {
  const folder = backupFolder(ctx)
  const files = listBackups(folder)
  return { folder, files, last: files[0]?.modified ?? null, lastError }
}

/** Is this copy a healthy POS database that this version can open and an owner can log in to? */
function usable(path: string): boolean {
  let db: DB | undefined
  try {
    db = new Database(path, { fileMustExist: true })
    const version = currentVersion(db)
    return db.pragma('integrity_check', { simple: true }) === 'ok' && version >= 1 && version <= SCHEMA_VERSION &&
      !!db.prepare("SELECT 1 FROM users WHERE role = 'owner' AND is_active = 1").get()
  } catch {
    return false
  } finally {
    db?.close()
  }
}

/**
 * Swaps in the backup. The current database is copied aside first (pos-before-restore-*.db),
 * and the swap is a rename, so a power cut leaves either the old or the new database, never half of one.
 * The caller must restart the app: ctx.db is closed afterwards.
 */
export async function restore(ctx: Ctx, source: string, by: string): Promise<void> {
  const live = ctx.db.name
  const incoming = `${live}.incoming`
  const clean = (path: string): void => ['-wal', '-shm'].forEach((x) => rmSync(path + x, { force: true }))
  // Check our own copy: opening the original would fail on a read-only USB drive.
  try { copyFileSync(source, incoming) } catch { fail('err.badBackup') }
  if (!usable(incoming)) {
    rmSync(incoming, { force: true })
    clean(incoming)
    fail('err.badBackup')
  }
  clean(incoming)
  const stamp = ctx.now().replace(/[: ]/g, '-')
  await ctx.db.backup(join(ctx.host.dataDir, `pos-before-restore-${stamp}.db`))
  ctx.db.close() // folds the WAL back into the file
  clean(live)
  renameSync(incoming, live)
  const fresh = openDatabase(live)
  fresh.prepare('INSERT INTO audit_log(user_id, action, details_json, created_at) VALUES (NULL, ?, ?, ?)')
    .run('restore', JSON.stringify({ file: source, by }), ctx.now())
  fresh.close()
}
