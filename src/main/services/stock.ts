import type { AdjustmentRow, AdjustReason, CountLine, PurchaseInput, PurchaseRow, Range, Supplier } from '@shared/types'
import { audit, type Ctx } from '../context'
import type { DB } from '../db'
import { fail } from '../errors'
import * as v from '../validate'
import { getTier } from './catalog'
import { moveStock } from './sales'

export const listSuppliers = (db: DB): Supplier[] => db.prepare('SELECT * FROM suppliers ORDER BY name').all() as Supplier[]

export function saveSupplier(ctx: Ctx, s: { name: string; phone: string; notes: string }): Supplier {
  const id = ctx.db.prepare('INSERT INTO suppliers(name, phone, notes, created_at) VALUES (?, ?, ?, ?)')
    .run(v.text(s.name, 60, true), v.text(s.phone, 40), v.text(s.notes, 300), ctx.now()).lastInsertRowid
  return ctx.db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id) as Supplier
}

export function purchase(ctx: Ctx, userId: number, p: PurchaseInput): { id: number; total: number } {
  const { db } = ctx
  return db.transaction(() => {
    const items = v.list<PurchaseInput['items'][number]>(p.items, 1, 200).map((i) => ({
      tier: getTier(db, v.id(i.tierId)), qty: v.int(i.qty, 1, 1_000_000), cost: v.int(i.cost, 0, 1_000_000)
    }))
    const total = items.reduce((s, i) => s + i.qty * i.cost, 0)
    const supplier = p.supplierId === null ? null : v.id(p.supplierId)
    const id = Number(db.prepare('INSERT INTO purchases(supplier_id, purchase_date, total_amount, notes, created_by, created_at) VALUES (?,?,?,?,?,?)')
      .run(supplier, v.date(p.purchaseDate), total, v.text(p.notes, 300), userId, ctx.now()).lastInsertRowid)
    const ins = db.prepare('INSERT INTO purchase_items(purchase_id, tier_id, qty, cost_per_piece, line_total) VALUES (?,?,?,?,?)')
    const cost = db.prepare('UPDATE price_tiers SET cost_price = ? WHERE id = ?')
    for (const i of items) { ins.run(id, i.tier.id, i.qty, i.cost, i.qty * i.cost); cost.run(i.cost, i.tier.id) }
    moveStock(db, items.map((i) => ({ tierId: i.tier.id, qty: i.qty })))
    audit(ctx, userId, 'purchase', { id, total, pieces: items.reduce((s, i) => s + i.qty, 0) })
    return { id, total }
  })()
}

export function listPurchases(db: DB, r: Range): PurchaseRow[] {
  const { from, to } = v.range(r)
  return db.prepare(`SELECT p.id, p.purchase_date, s.name supplier_name, p.total_amount, p.notes, p.created_at, SUM(i.qty) pieces,
      GROUP_CONCAT(t.label || ' × ' || i.qty || ' @ ' || i.cost_per_piece, ', ') detail
    FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id JOIN purchase_items i ON i.purchase_id = p.id JOIN price_tiers t ON t.id = i.tier_id
    WHERE p.purchase_date BETWEEN ? AND ? GROUP BY p.id ORDER BY p.purchase_date DESC, p.id DESC`).all(from, to) as PurchaseRow[]
}

function writeAdjustment(ctx: Ctx, userId: number, tierId: number, qty: number, reason: AdjustReason, notes: string): void {
  const t = getTier(ctx.db, tierId)
  ctx.db.prepare('INSERT INTO stock_adjustments(tier_id, qty_change, reason, notes, user_id, created_at) VALUES (?,?,?,?,?,?)').run(tierId, qty, reason, notes, userId, ctx.now())
  moveStock(ctx.db, [{ tierId, qty }])
  audit(ctx, userId, 'stock_adjust', { tier: t.label, qty, reason, before: t.stock_qty, after: t.stock_qty + qty })
}

export function adjust(ctx: Ctx, userId: number, a: { tierId: number; qty: number; reason: AdjustReason; notes: string }): void {
  ctx.db.transaction(() => {
    const t = getTier(ctx.db, v.id(a.tierId))
    const qty = v.int(a.qty, -1_000_000, 1_000_000)
    if (qty === 0) fail('err.zeroQty')
    if (qty < 0 && t.stock_qty + qty < 0) fail('err.noStock', { tier: t.label, left: t.stock_qty })
    writeAdjustment(ctx, userId, t.id, qty, v.oneOf(a.reason, ['damaged', 'lost', 'count_correction', 'other'] as const), v.text(a.notes, 200))
  })()
}

export function applyCount(ctx: Ctx, userId: number, lines: CountLine[], notes: string): { corrected: number } {
  return ctx.db.transaction(() => {
    let corrected = 0
    for (const l of v.list<CountLine>(lines, 1, 500)) {
      const t = getTier(ctx.db, v.id(l.tierId))
      // A sale or purchase since the page loaded would make the shown difference wrong.
      if (t.stock_qty !== l.systemQty) fail('err.stockMoved', { tier: t.label })
      const diff = v.int(l.counted, 0, 10_000_000) - t.stock_qty
      if (diff !== 0) { writeAdjustment(ctx, userId, t.id, diff, 'count_correction', v.text(notes, 200)); corrected++ }
    }
    return { corrected }
  })()
}

export function listAdjustments(db: DB, r: Range): AdjustmentRow[] {
  const { from, to } = v.range(r)
  return db.prepare(`SELECT a.id, t.label tier_label, a.qty_change, a.reason, a.notes, u.name user_name, a.created_at
    FROM stock_adjustments a JOIN price_tiers t ON t.id = a.tier_id JOIN users u ON u.id = a.user_id
    WHERE a.created_at BETWEEN ? AND ? ORDER BY a.id DESC`).all(`${from} 00:00:00`, `${to} 23:59:59`) as AdjustmentRow[]
}
