/** Price tiers and categories. */
import type { Category, Tier, TierInput } from '@shared/types'
import { audit, type Ctx } from '../context'
import type { DB } from '../db'
import { fail } from '../errors'
import * as v from '../validate'

export const TIER_COLORS = ['#0f766e', '#1d4ed8', '#b91c1c', '#7e22ce', '#b45309', '#15803d', '#be185d', '#0e7490', '#4338ca', '#a16207']

export const listTiers = (db: DB, all: boolean): Tier[] =>
  db.prepare(`SELECT * FROM price_tiers ${all ? '' : 'WHERE is_active = 1'} ORDER BY sort_order, id`).all() as Tier[]

function checkTier(db: DB, t: TierInput): TierInput {
  const key = t.shortcut_key ? v.text(t.shortcut_key, 1).toLowerCase() : null
  if (key && !/^[a-z0-9]$/.test(key)) fail('err.shortcut')
  if (!/^#[0-9a-f]{6}$/i.test(t.color)) fail('err.text')
  const active = v.bool(t.is_active)
  if (key && active && db.prepare('SELECT 1 FROM price_tiers WHERE shortcut_key = ? AND is_active = 1 AND id <> ?').get(key, t.id ?? 0)) fail('err.shortcutTaken', { key })
  return {
    label: v.text(t.label, 30, true), price: v.amount(t.price, 1), cost_price: v.amount(t.cost_price),
    low_stock_alert: v.int(t.low_stock_alert, 0, 1_000_000), shortcut_key: key, color: t.color, is_active: active
  }
}

export function insertTier(ctx: Ctx, input: TierInput): number {
  const t = checkTier(ctx.db, input)
  return Number(ctx.db.prepare(`INSERT INTO price_tiers(label, price, cost_price, low_stock_alert, shortcut_key, sort_order, color, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM price_tiers), ?, ?, ?)`)
    .run(t.label, t.price, t.cost_price, t.low_stock_alert, t.shortcut_key, t.color, t.is_active ? 1 : 0, ctx.now()).lastInsertRowid)
}

export function saveTier(ctx: Ctx, userId: number, input: TierInput): void {
  ctx.db.transaction(() => {
    if (input.id === undefined) {
      const newId = insertTier(ctx, input)
      audit(ctx, userId, 'tier_add', { id: newId, label: input.label, price: input.price })
      return
    }
    const old = getTier(ctx.db, v.id(input.id))
    const t = checkTier(ctx.db, input)
    ctx.db.prepare('UPDATE price_tiers SET label=?, price=?, cost_price=?, low_stock_alert=?, shortcut_key=?, color=?, is_active=? WHERE id=?')
      .run(t.label, t.price, t.cost_price, t.low_stock_alert, t.shortcut_key, t.color, t.is_active ? 1 : 0, old.id)
    if (old.price !== t.price || old.cost_price !== t.cost_price) {
      audit(ctx, userId, 'price_change', { tier: t.label, price_from: old.price, price_to: t.price, cost_from: old.cost_price, cost_to: t.cost_price })
    } else audit(ctx, userId, 'tier_edit', { tier: t.label, active: t.is_active })
  })()
}

export const getTier = (db: DB, id: number): Tier =>
  (db.prepare('SELECT * FROM price_tiers WHERE id = ?').get(id) as Tier | undefined) ?? fail('err.notFound')

export function reorder(db: DB, table: 'price_tiers' | 'categories', ids: number[]): void {
  const st = db.prepare(`UPDATE ${table} SET sort_order = ? WHERE id = ?`)
  db.transaction(() => v.list<number>(ids, 1, 500).forEach((x, i) => st.run(i, v.id(x))))()
}

/** Only rows nothing refers to can go; anything already used must be switched off instead. */
export function deleteTier(ctx: Ctx, userId: number, id: number): void {
  const t = getTier(ctx.db, v.id(id))
  const used = ['sale_items', 'purchase_items', 'stock_adjustments'].some((tb) => ctx.db.prepare(`SELECT 1 FROM ${tb} WHERE tier_id = ? LIMIT 1`).get(id))
  if (used) fail('err.inUse')
  ctx.db.prepare('DELETE FROM price_tiers WHERE id = ?').run(id)
  audit(ctx, userId, 'tier_delete', { tier: t.label })
}

export const listCategories = (db: DB, all: boolean): Category[] =>
  db.prepare(`SELECT * FROM categories ${all ? '' : 'WHERE is_active = 1'} ORDER BY sort_order, id`).all() as Category[]

export function saveCategory(db: DB, c: { id?: number; name: string; is_active: boolean }): void {
  const name = v.text(c.name, 30, true)
  const active = v.bool(c.is_active) ? 1 : 0
  if (db.prepare('SELECT 1 FROM categories WHERE name = ? AND id <> ?').get(name, c.id ?? 0)) fail('err.nameTaken')
  if (c.id === undefined) db.prepare('INSERT INTO categories(name, is_active, sort_order) VALUES (?, ?, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM categories))').run(name, active)
  else db.prepare('UPDATE categories SET name = ?, is_active = ? WHERE id = ?').run(name, active, v.id(c.id))
}
export function deleteCategory(db: DB, id: number): void {
  if (db.prepare('SELECT 1 FROM sale_items WHERE category_id = ? LIMIT 1').get(v.id(id))) fail('err.inUse')
  db.prepare('DELETE FROM categories WHERE id = ?').run(id)
}
