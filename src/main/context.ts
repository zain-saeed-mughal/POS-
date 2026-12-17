import { compareSync } from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import type { ExportInput, Printer, SessionUser } from '@shared/types'
import type { DB } from './db'
import { fail } from './errors'
import { pin as validPin } from './validate'

/** Everything that needs Electron, so the services can be tested without it. */
export interface Host {
  isDev: boolean
  version: string
  dataDir: string
  setKiosk(on: boolean): void
  pickImage(): Promise<string | null>
  pickFolder(): Promise<string | null>
  pickBackupFile(): Promise<string | null>
  saveExcel(input: ExportInput): Promise<string | null>
  printHtml(html: string, opts: { printer: string; widthMm: 58 | 80 }): Promise<void>
  printers(): Promise<Printer[]>
  relaunch(): void
}

interface Approval { userId: number; approverId: number; amount: number; subtotal: number; expires: number }

const MAX_TRIES = 5
const LOCK_MS = 30_000
const APPROVAL_MS = 30 * 60_000

/** Who is logged in, PIN checking with a brute-force delay, and single-use discount approvals. */
export class Session {
  private userId: number | null = null
  private tries = new Map<string, { count: number; until: number }>()
  private approvals = new Map<string, Approval>()

  constructor(private db: () => DB) {}

  /** Re-read on every call, so deactivating a user takes effect at once. */
  user(): SessionUser | null {
    if (this.userId === null) return null
    const u = this.db().prepare('SELECT id, name, username, role FROM users WHERE id = ? AND is_active = 1').get(this.userId) as SessionUser | undefined
    if (!u) this.end()
    return u ?? null
  }
  start(userId: number): void { this.userId = userId; this.approvals.clear() }
  end(): void { this.userId = null; this.approvals.clear() }

  login(userId: number, pin: string): SessionUser {
    const key = `user:${userId}`
    this.guard(key)
    const row = this.db().prepare('SELECT pin_hash FROM users WHERE id = ? AND is_active = 1').get(userId) as { pin_hash: string } | undefined
    if (!row || !compareSync(validPin(pin), row.pin_hash)) return this.miss(key)
    this.tries.delete(key)
    this.start(userId)
    return this.user() ?? fail('err.badPin')
  }

  /** Returns the owner whose PIN this is. */
  ownerByPin(pin: string): { id: number; name: string } {
    this.guard('owner')
    validPin(pin)
    const owners = this.db().prepare("SELECT id, name, pin_hash FROM users WHERE role = 'owner' AND is_active = 1").all() as { id: number; name: string; pin_hash: string }[]
    // Prefer the logged-in owner when two owners happen to share a PIN.
    owners.sort((a, b) => Number(b.id === this.userId) - Number(a.id === this.userId))
    const hit = owners.find((o) => compareSync(pin, o.pin_hash))
    if (!hit) return this.miss('owner')
    this.tries.delete('owner')
    return { id: hit.id, name: hit.name }
  }

  approve(approverId: number, amount: number, subtotal: number): string {
    const token = randomUUID()
    this.approvals.set(token, { userId: this.userId ?? 0, approverId, amount, subtotal, expires: Date.now() + APPROVAL_MS })
    return token
  }
  /** An approval covers up to `amount` off a bill of at least the size the owner saw. */
  approval(token: string | undefined, amount: number, subtotal: number): number | null {
    const a = token ? this.approvals.get(token) : undefined
    const ok = a && a.userId === this.userId && a.expires > Date.now() && amount <= a.amount && subtotal >= a.subtotal
    return ok ? a.approverId : null
  }
  spend(token: string | undefined): void { if (token) this.approvals.delete(token) }

  private guard(key: string): void {
    const t = this.tries.get(key)
    if (t && t.until > Date.now()) fail('err.tooManyTries', { seconds: Math.ceil((t.until - Date.now()) / 1000) })
  }
  private miss(key: string): never {
    const t = this.tries.get(key) ?? { count: 0, until: 0 }
    t.count += 1
    if (t.count >= MAX_TRIES) { t.until = Date.now() + LOCK_MS; t.count = 0 }
    this.tries.set(key, t)
    return fail('err.badPin')
  }
}

export interface Ctx {
  db: DB
  session: Session
  host: Host
  /** Karachi 'YYYY-MM-DD HH:MM:SS'; replaceable in tests. */
  now(): string
  log(level: 'info' | 'error', message: string, err?: unknown): void
}

export function audit(ctx: Ctx, userId: number | null, action: string, details: Record<string, unknown> = {}): void {
  ctx.db.prepare('INSERT INTO audit_log(user_id, action, details_json, created_at) VALUES (?, ?, ?, ?)')
    .run(userId, action, JSON.stringify(details), ctx.now())
}
