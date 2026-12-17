import { hashSync } from 'bcryptjs'
import type { In, LoginUser, SessionUser, SetupInput, UserRow } from '@shared/types'
import { audit, type Ctx } from '../context'
import type { DB } from '../db'
import { fail } from '../errors'
import * as v from '../validate'
import { insertTier, TIER_COLORS } from './catalog'
import { putSettings } from './settings'

export const needsSetup = (db: DB): boolean => !db.prepare('SELECT 1 FROM users LIMIT 1').get()

export const loginUsers = (db: DB): LoginUser[] =>
  db.prepare("SELECT id, name, role FROM users WHERE is_active = 1 ORDER BY role = 'owner', name").all() as LoginUser[]

export const listUsers = (db: DB): UserRow[] =>
  db.prepare('SELECT id, name, username, role, is_active, created_at FROM users ORDER BY is_active DESC, name').all() as UserRow[]

export function insertUser(ctx: Ctx, u: { name: string; username: string; role: 'owner' | 'cashier'; pin: string }): number {
  const name = v.text(u.name, 40, true)
  const username = v.text(u.username, 30, true)
  if (ctx.db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) fail('err.usernameTaken')
  return Number(ctx.db.prepare('INSERT INTO users(name, username, pin_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(name, username, hashSync(v.pin(u.pin), 10), v.oneOf(u.role, ['owner', 'cashier'] as const), ctx.now()).lastInsertRowid)
}

export function setup(ctx: Ctx, input: SetupInput): SessionUser {
  if (!needsSetup(ctx.db)) fail('err.alreadySetup')
  const tiers = v.list<SetupInput['tiers'][number]>(input.tiers, 1, 30)
  const ownerId = ctx.db.transaction(() => {
    putSettings(ctx.db, {
      shop_name: v.text(input.shop_name, 60, true), shop_address: v.text(input.shop_address, 160), shop_phone: v.text(input.shop_phone, 40)
    })
    const owner = insertUser(ctx, { name: input.owner_name, username: input.username, role: 'owner', pin: input.pin })
    tiers.forEach((t, i) => insertTier(ctx, {
      label: t.label, price: t.price, cost_price: t.cost_price, low_stock_alert: 20,
      shortcut_key: i < 9 ? String(i + 1) : null, color: TIER_COLORS[i % TIER_COLORS.length], is_active: true
    }))
    const cat = ctx.db.prepare('INSERT INTO categories(name, sort_order) VALUES (?, ?)')
    ;['Kitchen', 'Toys', 'Cosmetics', 'Stationery', 'Household'].forEach((c, i) => cat.run(c, i))
    audit(ctx, owner, 'setup', { shop: input.shop_name })
    return owner
  })()
  ctx.session.start(ownerId)
  return ctx.session.user() ?? fail('err.unexpected')
}

const activeOwners = (db: DB): number =>
  (db.prepare("SELECT COUNT(*) n FROM users WHERE role = 'owner' AND is_active = 1").get() as { n: number }).n

export function saveUser(ctx: Ctx, me: SessionUser, input: In<'users.save'>): void {
  ctx.db.transaction(() => {
    if (input.id === undefined) {
      const newId = insertUser(ctx, { ...input, pin: input.pin ?? '' })
      audit(ctx, me.id, 'user_add', { id: newId, name: input.name, role: input.role })
      return
    }
    const userId = v.id(input.id)
    const name = v.text(input.name, 40, true)
    const username = v.text(input.username, 30, true)
    const role = v.oneOf(input.role, ['owner', 'cashier'] as const)
    const active = v.bool(input.is_active)
    if (userId === me.id && (!active || role !== 'owner')) fail('err.selfLockout')
    if (ctx.db.prepare('SELECT 1 FROM users WHERE username = ? AND id <> ?').get(username, userId)) fail('err.usernameTaken')
    if (!active && ctx.db.prepare('SELECT 1 FROM shifts WHERE user_id = ? AND closed_at IS NULL').get(userId)) fail('err.userShiftOpen')
    const r = ctx.db.prepare('UPDATE users SET name = ?, username = ?, role = ?, is_active = ? WHERE id = ?').run(name, username, role, active ? 1 : 0, userId)
    if (!r.changes) fail('err.notFound')
    if (!activeOwners(ctx.db)) fail('err.lastOwner')
    audit(ctx, me.id, 'user_edit', { id: userId, name, role, active })
  })()
}

export function resetPin(ctx: Ctx, me: SessionUser, userId: number, pin: string): void {
  const r = ctx.db.prepare('UPDATE users SET pin_hash = ? WHERE id = ?').run(hashSync(v.pin(pin), 10), v.id(userId))
  if (!r.changes) fail('err.notFound')
  audit(ctx, me.id, 'pin_reset', { id: userId })
}
