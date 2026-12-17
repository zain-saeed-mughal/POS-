import { copyFileSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { extname, join } from 'node:path'
import type { Settings } from '@shared/types'
import { audit, type Ctx } from '../context'
import type { DB } from '../db'
import { fail } from '../errors'
import * as v from '../validate'

export const DEFAULTS: Settings = {
  shop_name: 'Dollar Store', shop_address: '', shop_phone: '',
  receipt_footer: 'No return without receipt. Exchange within 3 days.',
  logo_path: '', printer_name: '', receipt_width_mm: 80, auto_print: true,
  categories_enabled: true, allow_negative_stock: true, return_days_limit: 3,
  backup_folder: '', auto_backup: true, invoice_prefix: 'DS',
  auto_lock_minutes: 10, cashier_expenses: false, kiosk_sale: false, language: 'en'
}

export function getSettings(db: DB): Settings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
  const stored = Object.fromEntries(rows.filter((r) => r.key in DEFAULTS).map((r) => [r.key, JSON.parse(r.value) as unknown]))
  return { ...DEFAULTS, ...stored }
}

export function putSettings(db: DB, patch: Partial<Settings>): void {
  const st = db.prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
  db.transaction(() => { for (const [k, val] of Object.entries(patch)) st.run(k, JSON.stringify(val)) })()
}

const CHECKS: { [K in keyof Settings]?: (x: unknown) => Settings[K] } = {
  shop_name: (x) => v.text(x, 60, true), shop_address: (x) => v.text(x, 160), shop_phone: (x) => v.text(x, 40),
  receipt_footer: (x) => v.text(x, 300), printer_name: (x) => v.text(x, 260),
  receipt_width_mm: (x) => v.oneOf(x, [58, 80] as const), auto_print: v.bool,
  categories_enabled: v.bool, allow_negative_stock: v.bool, return_days_limit: (x) => v.int(x, 0, 365),
  auto_backup: v.bool, auto_lock_minutes: (x) => v.int(x, 1, 240), cashier_expenses: v.bool, kiosk_sale: v.bool,
  language: (x) => v.oneOf(x, ['en', 'ur'] as const),
  invoice_prefix: (x) => {
    const s = v.text(x, 6, true).toUpperCase()
    return /^[A-Z0-9]+$/.test(s) ? s : fail('err.prefix')
  }
}

/** logo_path and backup_folder are only set through their own file pickers. */
export function saveSettings(ctx: Ctx, userId: number, patch: Partial<Settings>): Settings {
  const clean: Record<string, unknown> = {}
  for (const [k, val] of Object.entries(patch)) {
    const check = CHECKS[k as keyof Settings]
    if (check) clean[k] = check(val)
  }
  const before = getSettings(ctx.db)
  const changed = Object.fromEntries(Object.entries(clean).filter(([k, val]) => before[k as keyof Settings] !== val))
  if (Object.keys(changed).length) {
    putSettings(ctx.db, changed as Partial<Settings>)
    audit(ctx, userId, 'settings_change', changed)
  }
  return getSettings(ctx.db)
}

export async function pickLogo(ctx: Ctx): Promise<Settings> {
  const src = await ctx.host.pickImage()
  if (src) {
    const dest = join(ctx.host.dataDir, `logo${extname(src).toLowerCase()}`)
    copyFileSync(src, dest)
    putSettings(ctx.db, { logo_path: dest })
  }
  return getSettings(ctx.db)
}
export function removeLogo(ctx: Ctx): Settings {
  const { logo_path } = getSettings(ctx.db)
  if (logo_path) rmSync(logo_path, { force: true })
  putSettings(ctx.db, { logo_path: '' })
  return getSettings(ctx.db)
}
export function logoDataUrl(db: DB): string | null {
  const { logo_path: p } = getSettings(db)
  if (!p || !existsSync(p)) return null
  const type = extname(p) === '.png' ? 'png' : 'jpeg'
  return `data:image/${type};base64,${readFileSync(p).toString('base64')}`
}
