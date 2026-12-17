import { daysBetween } from '@shared/format'
import type { ReturnInput, ReturnLookup, ReturnQuote, ReturnResult, SaleDetail, SaleHead, SessionUser } from '@shared/types'
import { audit, type Ctx } from '../context'
import type { DB } from '../db'
import { fail } from '../errors'
import * as v from '../validate'
import { getSale, moveStock, nextNumber } from './sales'
import { getSettings } from './settings'
import { drawerShift } from './shifts'

export function lookup(ctx: Ctx, invoiceNo: string): ReturnLookup {
  const no = v.text(invoiceNo, 40, true).toUpperCase()
  const row = ctx.db.prepare('SELECT id FROM sales WHERE invoice_no = ?').get(no) as { id: number } | undefined
  if (!row) return fail('err.invoiceNotFound')
  const sale = getSale(ctx.db, row.id)
  if (sale.status !== 'completed') fail('err.notCompleted')
  const ageDays = daysBetween(sale.created_at, ctx.now())
  const daysLimit = getSettings(ctx.db).return_days_limit
  return { ...sale, ageDays, daysLimit, tooOld: ageDays > daysLimit }
}

export const todaySales = (ctx: Ctx): SaleHead[] =>
  ctx.db.prepare(`SELECT s.*, u.name user_name, 0 refunded FROM sales s JOIN users u ON u.id = s.user_id
    WHERE s.status = 'completed' AND s.created_at >= ? ORDER BY s.id DESC LIMIT 200`).all(`${ctx.now().slice(0, 10)} 00:00:00`) as SaleHead[]

/** Spreads the bill discount over the lines so their net values add up exactly to the total paid. */
export function netLineValues(sale: Pick<SaleDetail, 'subtotal' | 'total' | 'items'>): Map<number, number> {
  const out = new Map<number, number>()
  let gross = 0
  let given = 0
  for (const i of sale.items) {
    gross += i.line_total
    const upTo = sale.subtotal ? Math.floor((gross * sale.total) / sale.subtotal) : 0
    out.set(i.id, upTo - given)
    given = upTo
  }
  return out
}

/** Refund value per line. Returning a bill in parts always adds up to what returning it at once would give. */
export function quote(db: DB, saleId: number, items: ReturnInput['items']): { sale: SaleDetail; lines: ReturnQuote[]; total: number } {
  const sale = getSale(db, saleId)
  if (sale.status !== 'completed') fail('err.notCompleted')
  const net = netLineValues(sale)
  const seen = new Set<number>()
  const lines = v.list<ReturnInput['items'][number]>(items, 1, 200).map((r) => {
    const item = sale.items.find((i) => i.id === r.saleItemId) ?? fail('err.notFound')
    if (seen.has(item.id)) fail('err.text')
    seen.add(item.id)
    const left = item.qty - item.returned_qty
    if (left < 1) fail('err.allReturned')
    const qty = v.int(r.qty, 1, left)
    const value = net.get(item.id) ?? 0
    const at = (n: number): number => Math.floor((value * n) / item.qty)
    return { saleItemId: item.id, amount: at(item.returned_qty + qty) - at(item.returned_qty) }
  })
  return { sale, lines, total: lines.reduce((s, l) => s + l.amount, 0) }
}

export function createReturn(ctx: Ctx, user: SessionUser, input: ReturnInput): ReturnResult {
  return writeReturn(ctx, user, ctx.session.ownerByPin(input.ownerPin), input)
}

/** Demo data only: returns one piece without asking for a PIN. Never reachable over IPC. */
export function createDemoReturn(ctx: Ctx, user: SessionUser, owner: SessionUser, sale: SaleDetail): void {
  writeReturn(ctx, user, owner, { saleId: sale.id, items: [{ saleItemId: sale.items[0].id, qty: 1 }], reason: 'Broken', refundMethod: 'cash', overrideDays: false })
}

function writeReturn(ctx: Ctx, user: SessionUser, approver: { id: number; name: string }, input: Omit<ReturnInput, 'ownerPin'>): ReturnResult {
  const { db } = ctx
  return db.transaction((): ReturnResult => {
    const q = quote(db, input.saleId, input.items)
    const method = v.oneOf(input.refundMethod, ['cash', 'wallet', 'card'] as const)
    const reason = v.text(input.reason, 200, true)
    const now = ctx.now()
    const age = daysBetween(q.sale.created_at, now)
    const limit = getSettings(db).return_days_limit
    if (age > limit && input.overrideDays !== true) fail('err.returnTooOld', { days: age, limit })
    const shift = drawerShift(db, user.id)
    if (method === 'cash' && !shift) fail('err.noDrawer')

    const returnNo = nextNumber(db, 'returns', 'RET', now)
    const id = Number(db.prepare(`INSERT INTO returns(return_no, original_sale_id, user_id, approved_by, shift_id, refund_amount, refund_method, reason, created_at)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(returnNo, q.sale.id, user.id, approver.id, shift?.id ?? null, q.total, method, reason, now).lastInsertRowid)
    const st = db.prepare('INSERT INTO return_items(return_id, sale_item_id, qty, amount) VALUES (?,?,?,?)')
    q.lines.forEach((l, i) => st.run(id, l.saleItemId, input.items[i].qty, l.amount))
    moveStock(db, input.items.map((r) => ({ tierId: q.sale.items.find((i) => i.id === r.saleItemId)?.tier_id ?? null, qty: r.qty })))
    audit(ctx, user.id, 'return', { return_no: returnNo, invoice: q.sale.invoice_no, refund: q.total, method, reason, approved_by: approver.name, override_days: age > limit })
    return { id, returnNo, refund: q.total }
  })()
}
