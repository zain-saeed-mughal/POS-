import { addDays } from '@shared/format'
import type { AuditQuery, AuditRow, CashierReport, CashierRow, Dashboard, GroupRow, HourRow, Page, ProfitReport, Range, SalesSummary } from '@shared/types'
import type { Ctx } from '../context'
import type { DB } from '../db'
import * as v from '../validate'
import { openShifts, shiftSummary } from './shifts'

/** Sales count on the day they were made; returns count on the day the money went back. Void bills never count. */
const span = (r: Range): [string, string] => {
  const { from, to } = v.range(r)
  return [`${from} 00:00:00`, `${to} 23:59:59`]
}

export function summary(db: DB, r: Range): SalesSummary {
  const s = span(r)
  const a = db.prepare(`SELECT COUNT(*) bills, COALESCE(SUM(subtotal),0) gross, COALESCE(SUM(discount),0) discount, COALESCE(SUM(total),0) total,
      COALESCE(SUM(paid_cash - change_given),0) cash, COALESCE(SUM(paid_wallet),0) wallet, COALESCE(SUM(paid_card),0) card
    FROM sales WHERE status = 'completed' AND created_at BETWEEN ? AND ?`).get(...s) as Pick<SalesSummary, 'bills' | 'gross' | 'discount' | 'total' | 'cash' | 'wallet' | 'card'>
  const b = db.prepare(`SELECT COALESCE(SUM(refund_amount),0) returns,
      COALESCE(SUM(CASE WHEN refund_method='cash' THEN refund_amount END),0) refund_cash,
      COALESCE(SUM(CASE WHEN refund_method='wallet' THEN refund_amount END),0) refund_wallet,
      COALESCE(SUM(CASE WHEN refund_method='card' THEN refund_amount END),0) refund_card
    FROM returns WHERE created_at BETWEEN ? AND ?`).get(...s) as Pick<SalesSummary, 'returns' | 'refund_cash' | 'refund_wallet' | 'refund_card'>
  return { ...a, ...b, average: a.bills ? Math.round(a.total / a.bills) : 0, net: a.total - b.returns }
}

function grouped(db: DB, r: Range, col: 'tier_id' | 'category_id', table: 'price_tiers' | 'categories', nameCol: string, none: string): GroupRow[] {
  const s = span(r)
  return db.prepare(`
    WITH sold AS (SELECT i.${col} g, SUM(i.qty) qty, SUM(i.line_total) revenue FROM sale_items i JOIN sales s ON s.id = i.sale_id
        WHERE s.status = 'completed' AND s.created_at BETWEEN ? AND ? GROUP BY 1),
      back AS (SELECT i.${col} g, SUM(ri.qty) qty, SUM(ri.amount) amount FROM return_items ri JOIN returns r ON r.id = ri.return_id
        JOIN sale_items i ON i.id = ri.sale_item_id WHERE r.created_at BETWEEN ? AND ? GROUP BY 1),
      keys AS (SELECT g FROM sold UNION SELECT g FROM back)
    SELECT k.g id, COALESCE(n.${nameCol}, '${none}') label, COALESCE(sold.qty,0) qty, COALESCE(sold.revenue,0) revenue,
      COALESCE(back.qty,0) returned_qty, COALESCE(back.amount,0) returned
    FROM keys k LEFT JOIN sold ON sold.g IS k.g LEFT JOIN back ON back.g IS k.g LEFT JOIN ${table} n ON n.id = k.g
    ORDER BY n.id IS NULL, n.sort_order, n.id`).all(...s, ...s) as GroupRow[]
}
export const byTier = (db: DB, r: Range): GroupRow[] => grouped(db, r, 'tier_id', 'price_tiers', 'label', 'Custom price')
export const byCategory = (db: DB, r: Range): GroupRow[] => grouped(db, r, 'category_id', 'categories', 'name', 'No category')

export function profit(db: DB, r: Range): ProfitReport {
  const s = span(r)
  const num = (sql: string): number => (db.prepare(sql).get(...s) as { n: number }).n
  const sold = num("SELECT COALESCE(SUM(i.unit_cost * i.qty),0) n FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE s.status='completed' AND s.created_at BETWEEN ? AND ?")
  const back = num('SELECT COALESCE(SUM(i.unit_cost * ri.qty),0) n FROM return_items ri JOIN returns r ON r.id = ri.return_id JOIN sale_items i ON i.id = ri.sale_item_id WHERE r.created_at BETWEEN ? AND ?')
  const uncosted = num("SELECT COALESCE(SUM(i.line_total),0) n FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE i.unit_cost = 0 AND s.status='completed' AND s.created_at BETWEEN ? AND ?")
  const expense_by_category = db.prepare('SELECT category, SUM(amount) amount FROM expenses WHERE expense_date BETWEEN ? AND ? GROUP BY category ORDER BY 2 DESC').all(r.from, r.to) as ProfitReport['expense_by_category']
  const expenses = expense_by_category.reduce((t, e) => t + e.amount, 0)
  const net_sales = summary(db, r).net
  const cogs = sold - back
  return { net_sales, cogs, gross_profit: net_sales - cogs, expenses, net_profit: net_sales - cogs - expenses, uncosted_sales: uncosted, expense_by_category }
}

export function cashiers(db: DB, r: Range): CashierReport {
  const s = span(r)
  const rows = db.prepare(`SELECT u.id user_id, u.name, COALESCE(a.bills,0) bills, COALESCE(a.sales,0) sales, COALESCE(a.discount,0) discount, COALESCE(b.returns,0) returns
    FROM users u LEFT JOIN (SELECT user_id, COUNT(*) bills, SUM(total) sales, SUM(discount) discount FROM sales WHERE status='completed' AND created_at BETWEEN ? AND ? GROUP BY user_id) a ON a.user_id = u.id
    LEFT JOIN (SELECT user_id, SUM(refund_amount) returns FROM returns WHERE created_at BETWEEN ? AND ? GROUP BY user_id) b ON b.user_id = u.id
    WHERE a.bills > 0 OR b.returns > 0 ORDER BY 4 DESC`).all(...s, ...s) as CashierRow[]
  const ids = db.prepare('SELECT id FROM shifts WHERE opened_at BETWEEN ? AND ? ORDER BY id DESC').all(...s) as { id: number }[]
  return { cashiers: rows, shifts: ids.map((x) => shiftSummary(db, x.id)) }
}

export function hourly(db: DB, r: Range): HourRow[] {
  const rows = db.prepare(`SELECT CAST(substr(created_at, 12, 2) AS INTEGER) hour, COUNT(*) bills, SUM(total) sales
    FROM sales WHERE status='completed' AND created_at BETWEEN ? AND ? GROUP BY 1`).all(...span(r)) as HourRow[]
  const map = new Map(rows.map((x) => [x.hour, x]))
  const first = Math.min(9, ...map.keys())
  const last = Math.max(22, ...map.keys())
  return Array.from({ length: last - first + 1 }, (_, i) => map.get(first + i) ?? { hour: first + i, bills: 0, sales: 0 })
}

export function dashboard(ctx: Ctx): Dashboard {
  const today = ctx.now().slice(0, 10)
  const r = { from: today, to: today }
  const s = summary(ctx.db, r)
  const open = openShifts(ctx.db)
  const low = ctx.db.prepare('SELECT COUNT(*) n FROM price_tiers WHERE is_active = 1 AND stock_qty <= low_stock_alert').get() as { n: number }
  return {
    sales: s.net, bills: s.bills, profit: profit(ctx.db, r).net_profit,
    cash_in_drawer: open.reduce((t, x) => t + x.expected_cash, 0), open_shifts: open.length, low_stock: low.n,
    week: Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((date) => ({ date, sales: summary(ctx.db, { from: date, to: date }).net })),
    top: byTier(ctx.db, r).filter((t) => t.qty > 0).sort((a, b) => b.qty - a.qty).slice(0, 5)
  }
}

export function listAudit(db: DB, q: AuditQuery): Page<AuditRow> {
  const where = ['a.created_at BETWEEN ? AND ?']
  const args: (string | number)[] = [...span(q)]
  if (q.action) { where.push('a.action = ?'); args.push(v.text(q.action, 40)) }
  if (q.userId !== null) { where.push('a.user_id = ?'); args.push(v.id(q.userId)) }
  const w = where.join(' AND ')
  const total = (db.prepare(`SELECT COUNT(*) n FROM audit_log a WHERE ${w}`).get(...args) as { n: number }).n
  const rows = db.prepare(`SELECT a.*, u.name user_name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id WHERE ${w} ORDER BY a.id DESC LIMIT 100 OFFSET ?`).all(...args, v.int(q.offset, 0, 1e9)) as AuditRow[]
  return { rows, total }
}
