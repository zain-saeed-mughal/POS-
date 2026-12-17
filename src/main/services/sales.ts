import type { HeldBill, HoldInput, Page, SaleDetail, SaleHead, SaleInput, SaleItem, SaleLineInput, SaleResult, SalesQuery, SessionUser } from '@shared/types'
import { audit, type Ctx } from '../context'
import type { DB } from '../db'
import { fail } from '../errors'
import * as v from '../validate'
import { getTier } from './catalog'
import { getSettings } from './settings'
import { currentShift } from './shifts'

interface Line { tierId: number | null; categoryId: number | null; label: string; price: number; cost: number; qty: number; total: number }

/** Prices and costs always come from the database; only custom lines carry their own price. */
function priceLines(db: DB, input: SaleLineInput[]): Line[] {
  const useCats = getSettings(db).categories_enabled
  return v.list<SaleLineInput>(input, 1, 200).map((l) => {
    const qty = v.int(l.qty, 1, 9999)
    let categoryId: number | null = null
    if (useCats && l.categoryId !== null) {
      categoryId = v.id(l.categoryId)
      if (!db.prepare('SELECT 1 FROM categories WHERE id = ?').get(categoryId)) fail('err.notFound')
    }
    if (l.tierId === null) {
      const price = v.int(l.unitPrice, 1, 1_000_000)
      return { tierId: null, categoryId, label: 'Custom item', price, cost: 0, qty, total: price * qty }
    }
    const t = getTier(db, v.id(l.tierId))
    if (!t.is_active) fail('err.tierOff', { tier: t.label })
    return { tierId: t.id, categoryId, label: t.label, price: t.price, cost: t.cost_price, qty, total: t.price * qty }
  })
}

function blockNegativeStock(db: DB, lines: Line[]): void {
  if (getSettings(db).allow_negative_stock) return
  const need = new Map<number, number>()
  for (const l of lines) if (l.tierId !== null) need.set(l.tierId, (need.get(l.tierId) ?? 0) + l.qty)
  for (const [tierId, qty] of need) {
    const t = getTier(db, tierId)
    if (t.stock_qty < qty) fail('err.noStock', { tier: t.label, left: t.stock_qty })
  }
}

type HeldRow = Pick<SaleHead, 'id' | 'discount' | 'subtotal' | 'total'> & { discount_approved_by: number | null }
function heldRow(db: DB, id: number | undefined): HeldRow | undefined {
  if (id === undefined) return undefined
  const r = db.prepare("SELECT * FROM sales WHERE id = ? AND status = 'held'").get(v.id(id)) as HeldRow | undefined
  return r ?? fail('err.heldGone')
}

/** Who approved this discount: a PIN approval, or the approval stored on the held bill. */
function discountApprover(ctx: Ctx, discount: number, subtotal: number, token?: string, held?: HeldRow): number | null {
  if (discount === 0) return null
  if (discount > subtotal) fail('err.discountTooBig')
  const byPin = ctx.session.approval(token, discount, subtotal)
  if (byPin !== null) return byPin
  if (held?.discount_approved_by && discount <= held.discount && subtotal >= held.subtotal) return held.discount_approved_by
  return fail('err.needApproval')
}

function writeItems(db: DB, saleId: number, lines: Line[]): void {
  db.prepare('DELETE FROM sale_items WHERE sale_id = ?').run(saleId) // only ever a held bill's draft lines
  const st = db.prepare('INSERT INTO sale_items(sale_id, tier_id, category_id, label, unit_price, unit_cost, qty, line_total) VALUES (?,?,?,?,?,?,?,?)')
  for (const l of lines) st.run(saleId, l.tierId, l.categoryId, l.label, l.price, l.cost, l.qty, l.total)
}

/** Next daily number, e.g. DS-261217-0001. */
export function nextNumber(db: DB, table: 'sales' | 'returns', prefix: string, now: string): string {
  const col = table === 'sales' ? 'invoice_no' : 'return_no'
  const head = `${prefix}-${now.slice(2, 4)}${now.slice(5, 7)}${now.slice(8, 10)}-`
  // Range on the unique index, so this stays fast however many bills there are.
  const row = db.prepare(`SELECT MAX(CAST(substr(${col}, ?) AS INTEGER)) n FROM ${table} WHERE ${col} >= ? AND ${col} < ?`)
    .get(head.length + 1, head, `${head}:`) as { n: number | null }
  return head + String((row.n ?? 0) + 1).padStart(4, '0')
}

export function moveStock(db: DB, moves: { tierId: number | null; qty: number }[]): void {
  const st = db.prepare('UPDATE price_tiers SET stock_qty = stock_qty + ? WHERE id = ?')
  for (const m of moves) if (m.tierId !== null) st.run(m.qty, m.tierId)
}

export function completeSale(ctx: Ctx, user: SessionUser, input: SaleInput): SaleResult {
  const { db } = ctx
  const result = db.transaction((): SaleResult => {
    const shift = currentShift(db, user.id) ?? fail('err.noShift')
    const held = heldRow(db, input.heldId)
    const lines = priceLines(db, input.lines)
    const subtotal = lines.reduce((s, l) => s + l.total, 0)
    const discount = v.amount(input.discount)
    const approver = discountApprover(ctx, discount, subtotal, input.approvalToken, held)
    const total = subtotal - discount
    if (total !== input.expectedTotal) fail('err.priceChanged')
    blockNegativeStock(db, lines)

    const cash = v.amount(input.payment?.cash)
    const wallet = v.amount(input.payment?.wallet)
    const card = v.amount(input.payment?.card)
    if (wallet + card > total) fail('err.overpaid')
    const change = cash + wallet + card - total
    if (change < 0) fail('err.underpaid')

    const now = ctx.now()
    const invoiceNo = nextNumber(db, 'sales', getSettings(db).invoice_prefix, now)
    const row = [invoiceNo, shift.id, user.id, subtotal, discount, total, cash, wallet, card, change, approver, now]
    let saleId: number
    if (held) {
      saleId = held.id
      db.prepare(`UPDATE sales SET invoice_no=?, shift_id=?, user_id=?, subtotal=?, discount=?, total=?, paid_cash=?, paid_wallet=?, paid_card=?,
        change_given=?, discount_approved_by=?, created_at=?, status='completed' WHERE id=?`).run(...row, saleId)
    } else {
      saleId = Number(db.prepare(`INSERT INTO sales(invoice_no, shift_id, user_id, subtotal, discount, total, paid_cash, paid_wallet, paid_card,
        change_given, discount_approved_by, created_at, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'completed')`).run(...row).lastInsertRowid)
    }
    writeItems(db, saleId, lines)
    moveStock(db, lines.map((l) => ({ tierId: l.tierId, qty: -l.qty })))
    if (discount) audit(ctx, user.id, 'discount', { invoice: invoiceNo, amount: discount, approved_by: (db.prepare('SELECT name FROM users WHERE id = ?').get(approver) as { name: string }).name })
    return { id: saleId, invoiceNo, total, change }
  })()
  ctx.session.spend(input.approvalToken)
  return result
}

export function holdSale(ctx: Ctx, user: SessionUser, input: HoldInput): { id: number } {
  const { db } = ctx
  return db.transaction(() => {
    const shift = currentShift(db, user.id) ?? fail('err.noShift')
    const held = heldRow(db, input.heldId)
    const lines = priceLines(db, input.lines)
    const subtotal = lines.reduce((s, l) => s + l.total, 0)
    const discount = v.amount(input.discount)
    const approver = discountApprover(ctx, discount, subtotal, input.approvalToken, held)
    const row = [shift.id, user.id, subtotal, discount, subtotal - discount, approver, ctx.now()]
    let id: number
    if (held) {
      id = held.id
      db.prepare('UPDATE sales SET shift_id=?, user_id=?, subtotal=?, discount=?, total=?, discount_approved_by=?, created_at=? WHERE id=?').run(...row, id)
    } else {
      id = Number(db.prepare("INSERT INTO sales(shift_id, user_id, subtotal, discount, total, discount_approved_by, created_at, status) VALUES (?,?,?,?,?,?,?,'held')").run(...row).lastInsertRowid)
    }
    writeItems(db, id, lines)
    return { id }
  })()
}

export const heldBills = (db: DB): HeldBill[] =>
  db.prepare(`SELECT s.id, s.created_at, s.total, u.name user_name, (SELECT SUM(qty) FROM sale_items WHERE sale_id = s.id) pieces
    FROM sales s JOIN users u ON u.id = s.user_id WHERE s.status = 'held' ORDER BY s.id`).all() as HeldBill[]

/** The bill stays in the held list until it is paid, so a power cut after recall loses nothing. */
export function recall(db: DB, id: number): SaleDetail {
  heldRow(db, id)
  return getSale(db, id)
}

export function discardHeld(ctx: Ctx, user: SessionUser, id: number): void {
  const h = heldRow(ctx.db, id) ?? fail('err.heldGone')
  ctx.db.transaction(() => {
    ctx.db.prepare("UPDATE sales SET status='void', voided_by=?, voided_at=?, void_reason='Held bill discarded' WHERE id=?").run(user.id, ctx.now(), h.id)
    audit(ctx, user.id, 'held_discard', { total: h.total })
  })()
}

const HEAD = `SELECT s.*, u.name user_name, (SELECT COALESCE(SUM(refund_amount),0) FROM returns r WHERE r.original_sale_id = s.id) refunded
  FROM sales s JOIN users u ON u.id = s.user_id`

export function getSale(db: DB, id: number): SaleDetail {
  const head = db.prepare(`${HEAD} WHERE s.id = ?`).get(v.id(id)) as SaleHead | undefined
  if (!head) return fail('err.notFound')
  const items = db.prepare(`SELECT i.*, c.name category_name,
      (SELECT COALESCE(SUM(qty),0) FROM return_items ri WHERE ri.sale_item_id = i.id) returned_qty
    FROM sale_items i LEFT JOIN categories c ON c.id = i.category_id WHERE i.sale_id = ? ORDER BY i.id`).all(id) as SaleItem[]
  return { ...head, items }
}

/** Sales history. Cashiers only ever see their own bills. */
export function listSales(db: DB, user: SessionUser, q: SalesQuery): Page<SaleHead> {
  const r = v.range(q)
  const where = ['s.invoice_no IS NOT NULL', 's.created_at BETWEEN ? AND ?']
  const args: (string | number)[] = [`${r.from} 00:00:00`, `${r.to} 23:59:59`]
  const search = v.text(q.search, 40)
  if (search) { where.push('instr(lower(s.invoice_no), lower(?)) > 0'); args.push(search) }
  if (q.status !== 'all') { where.push('s.status = ?'); args.push(v.oneOf(q.status, ['completed', 'void'] as const)) }
  if (user.role !== 'owner') { where.push('s.user_id = ?'); args.push(user.id) }
  const w = where.join(' AND ')
  const total = (db.prepare(`SELECT COUNT(*) n FROM sales s WHERE ${w}`).get(...args) as { n: number }).n
  const rows = db.prepare(`${HEAD} WHERE ${w} ORDER BY s.created_at DESC, s.id DESC LIMIT 100 OFFSET ?`).all(...args, v.int(q.offset, 0, 1e9)) as SaleHead[]
  return { rows, total }
}

/** Only while its shift is open: the customer's cash goes back from the same drawer. Later, use a return. */
export function voidSale(ctx: Ctx, user: SessionUser, id: number, reason: string, ownerPin: string): void {
  const approver = ctx.session.ownerByPin(ownerPin)
  ctx.db.transaction(() => {
    const s = getSale(ctx.db, id)
    if (s.status !== 'completed') fail('err.notCompleted')
    if (s.items.some((i) => i.returned_qty > 0)) fail('err.hasReturns')
    if (!ctx.db.prepare('SELECT 1 FROM shifts WHERE id = ? AND closed_at IS NULL').get(s.shift_id)) fail('err.voidShiftClosed')
    const why = v.text(reason, 200, true)
    ctx.db.prepare("UPDATE sales SET status='void', voided_by=?, voided_at=?, void_reason=? WHERE id=?").run(approver.id, ctx.now(), why, s.id)
    moveStock(ctx.db, s.items.map((i) => ({ tierId: i.tier_id, qty: i.qty })))
    audit(ctx, user.id, 'sale_void', { invoice: s.invoice_no, total: s.total, reason: why })
  })()
}
