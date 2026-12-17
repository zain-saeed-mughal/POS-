import type { OpenShift, SessionUser, ShiftSummary } from '@shared/types'
import { audit, type Ctx } from '../context'
import type { DB } from '../db'
import { fail } from '../errors'
import * as v from '../validate'

const OPEN = `SELECT s.id, s.opened_at, s.opening_cash, s.user_id, u.name user_name FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.closed_at IS NULL`

export const currentShift = (db: DB, userId: number): OpenShift | null =>
  (db.prepare(`${OPEN} AND s.user_id = ?`).get(userId) as OpenShift | undefined) ?? null

/**
 * The drawer that cash leaves from for a refund or petty-cash expense:
 * the user's own shift, else the newest open one (an owner working at a cashier's till).
 */
export const drawerShift = (db: DB, userId: number): OpenShift | null =>
  currentShift(db, userId) ?? (db.prepare(`${OPEN} ORDER BY s.id DESC LIMIT 1`).get() as OpenShift | undefined) ?? null

export function openShift(ctx: Ctx, user: SessionUser, openingCash: number): OpenShift {
  const cash = v.amount(openingCash)
  if (currentShift(ctx.db, user.id)) fail('err.shiftAlreadyOpen')
  const id = ctx.db.prepare('INSERT INTO shifts(user_id, opened_at, opening_cash) VALUES (?, ?, ?)').run(user.id, ctx.now(), cash).lastInsertRowid
  audit(ctx, user.id, 'shift_open', { shift: Number(id), opening_cash: cash })
  return currentShift(ctx.db, user.id) ?? fail('err.unexpected')
}

export function shiftSummary(db: DB, id: number): ShiftSummary {
  const s = db.prepare('SELECT s.*, u.name user_name FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.id = ?').get(id) as
    | (Omit<ShiftSummary, 'expected_cash'> & { expected_cash: number | null }) | undefined
  if (!s) return fail('err.notFound')
  const sales = db.prepare(`SELECT COUNT(*) bills, COALESCE(SUM(total),0) total_sales, COALESCE(SUM(discount),0) discount,
      COALESCE(SUM(paid_cash - change_given),0) cash_sales, COALESCE(SUM(paid_wallet),0) wallet_sales, COALESCE(SUM(paid_card),0) card_sales
    FROM sales WHERE shift_id = ? AND status = 'completed'`).get(id) as Pick<ShiftSummary, 'bills' | 'total_sales' | 'discount' | 'cash_sales' | 'wallet_sales' | 'card_sales'>
  const ref = db.prepare(`SELECT COALESCE(SUM(CASE WHEN refund_method='cash' THEN refund_amount END),0) cash_refunds,
      COALESCE(SUM(CASE WHEN refund_method<>'cash' THEN refund_amount END),0) other_refunds FROM returns WHERE shift_id = ?`).get(id) as Pick<ShiftSummary, 'cash_refunds' | 'other_refunds'>
  const exp = db.prepare('SELECT COALESCE(SUM(amount),0) cash_expenses FROM expenses WHERE shift_id = ?').get(id) as { cash_expenses: number }
  const live = s.opening_cash + sales.cash_sales - ref.cash_refunds - exp.cash_expenses
  return {
    id: s.id, user_id: s.user_id, user_name: s.user_name, opened_at: s.opened_at, closed_at: s.closed_at, opening_cash: s.opening_cash,
    ...sales, ...ref, ...exp, expected_cash: s.expected_cash ?? live, closing_cash_counted: s.closing_cash_counted, difference: s.difference, notes: s.notes
  }
}

export function closeShift(ctx: Ctx, user: SessionUser, shiftId: number, counted: number, notes: string): ShiftSummary {
  return ctx.db.transaction(() => {
    const s = shiftSummary(ctx.db, v.id(shiftId))
    if (s.user_id !== user.id && user.role !== 'owner') fail('err.forbidden')
    if (s.closed_at) fail('err.shiftClosed')
    const cash = v.amount(counted)
    const difference = cash - s.expected_cash
    ctx.db.prepare('UPDATE shifts SET closed_at=?, closing_cash_counted=?, expected_cash=?, difference=?, notes=? WHERE id=?')
      .run(ctx.now(), cash, s.expected_cash, difference, v.text(notes, 300), s.id)
    audit(ctx, user.id, 'shift_close', { shift: s.id, cashier: s.user_name, expected: s.expected_cash, counted: cash, difference })
    return shiftSummary(ctx.db, s.id)
  })()
}

export const openShifts = (db: DB): ShiftSummary[] =>
  (db.prepare('SELECT id FROM shifts WHERE closed_at IS NULL ORDER BY id').all() as { id: number }[]).map((r) => shiftSummary(db, r.id))

export const closedShiftsOf = (db: DB, userId: number): ShiftSummary[] =>
  (db.prepare('SELECT id FROM shifts WHERE user_id = ? AND closed_at IS NOT NULL ORDER BY id DESC LIMIT 10').all(userId) as { id: number }[]).map((r) => shiftSummary(db, r.id))
