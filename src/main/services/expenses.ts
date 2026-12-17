import type { ExpenseInput, ExpenseRow, Range, SessionUser } from '@shared/types'
import { EXPENSE_CATEGORIES } from '@shared/constants'
import { audit, type Ctx } from '../context'
import type { DB } from '../db'
import { fail } from '../errors'
import * as v from '../validate'
import { getSettings } from './settings'
import { currentShift, drawerShift } from './shifts'

/** Cashiers may only record petty cash: today, out of their own drawer, and only if the owner allows it. */
export function addExpense(ctx: Ctx, user: SessionUser, e: ExpenseInput): { id: number } {
  const owner = user.role === 'owner'
  if (!owner && !getSettings(ctx.db).cashier_expenses) fail('err.forbidden')
  const fromDrawer = owner ? v.bool(e.fromDrawer) : true
  const date = owner ? v.date(e.expenseDate) : ctx.now().slice(0, 10)
  const shift = !fromDrawer ? null : owner ? drawerShift(ctx.db, user.id) : currentShift(ctx.db, user.id)
  if (fromDrawer && !shift) fail('err.noDrawer')
  const category = v.oneOf(e.category, EXPENSE_CATEGORIES)
  const amount = v.amount(e.amount, 1)
  const id = Number(ctx.db.prepare('INSERT INTO expenses(category, amount, notes, expense_date, user_id, shift_id, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(category, amount, v.text(e.notes, 200), date, user.id, shift?.id ?? null, ctx.now()).lastInsertRowid)
  audit(ctx, user.id, 'expense_add', { category, amount, from_drawer: fromDrawer })
  return { id }
}

export function listExpenses(db: DB, user: SessionUser, r: Range): ExpenseRow[] {
  const { from, to } = v.range(r)
  return db.prepare(`SELECT e.id, e.category, e.amount, e.notes, e.expense_date, u.name user_name, e.shift_id IS NOT NULL from_drawer, e.created_at
    FROM expenses e JOIN users u ON u.id = e.user_id WHERE e.expense_date BETWEEN ? AND ? AND (? OR e.user_id = ?)
    ORDER BY e.expense_date DESC, e.id DESC`).all(from, to, user.role === 'owner' ? 1 : 0, user.id) as ExpenseRow[]
}

export function deleteExpense(ctx: Ctx, userId: number, id: number): void {
  const e = ctx.db.prepare('SELECT e.*, s.closed_at FROM expenses e LEFT JOIN shifts s ON s.id = e.shift_id WHERE e.id = ?').get(v.id(id)) as
    { category: string; amount: number; expense_date: string; closed_at: string | null } | undefined
  if (!e) return fail('err.notFound')
  if (e.closed_at) fail('err.shiftClosed')
  ctx.db.prepare('DELETE FROM expenses WHERE id = ?').run(id)
  audit(ctx, userId, 'expense_delete', { category: e.category, amount: e.amount, date: e.expense_date })
}
