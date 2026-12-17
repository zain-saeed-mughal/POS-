/** Development-only sample data: 2 cashiers, stock, purchases, expenses and 30 days of sales, all through the real services. */
import { hashSync } from 'bcryptjs'
import { addDays } from '@shared/format'
import type { SessionUser } from '@shared/types'
import type { Ctx } from '../context'
import { fail } from '../errors'
import { listCategories, listTiers } from './catalog'
import { addExpense } from './expenses'
import { createDemoReturn } from './returns'
import { completeSale, getSale } from './sales'
import { closeShift, openShift, shiftSummary } from './shifts'
import { adjust, purchase, saveSupplier } from './stock'

export function loadDemo(ctx: Ctx, owner: SessionUser): void {
  const { db } = ctx
  if (!ctx.host.isDev || db.prepare('SELECT 1 FROM sales LIMIT 1').get()) fail('err.demo')
  // Fixed seed, so every demo database is the same.
  let seed = 20261
  const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n) }
  const pick = <T>(a: T[]): T => a[rnd(a.length)]
  const today = ctx.now().slice(0, 10)
  let clock = ctx.now()
  const demo: Ctx = { ...ctx, now: () => clock }

  db.transaction(() => {
    const addUser = db.prepare("INSERT INTO users(name, username, pin_hash, role, created_at) VALUES (?, ?, ?, 'cashier', ?)")
    const cashiers: SessionUser[] = ([['Ayesha', 'ayesha', '1111'], ['Bilal', 'bilal', '2222']] as const).map(([name, username, pin]) => ({
      id: Number(addUser.run(name, username, hashSync(pin, 10), clock).lastInsertRowid), name, username, role: 'cashier' as const
    }))
    const tiers = listTiers(db, false)
    const cats = listCategories(db, false)
    clock = `${addDays(today, -31)} 10:00:00`
    const supplier = saveSupplier(demo, { name: 'Raja Bazaar Wholesale', phone: '0300-0000000', notes: 'Demo supplier' })
    const restock = (qty: number, date: string): void => {
      purchase(demo, owner.id, { supplierId: supplier.id, purchaseDate: date, notes: '', items: tiers.map((t) => ({ tierId: t.id, qty: Math.ceil((qty * 7) / tiers.length) + rnd(60), cost: Math.round(t.price * 0.65) })) })
    }
    restock(700, addDays(today, -31))

    for (let d = 30; d >= 0; d--) {
      const day = addDays(today, -d)
      const limit = d === 0 ? ctx.now() : '9999'
      if (d % 10 === 5) { clock = `${day} 10:30:00`; restock(250, day) }
      cashiers.forEach((c, i) => {
        const start = i ? 16 : 10
        clock = `${day} ${start}:00:00`
        if (clock >= limit) return
        const shift = openShift(demo, c, 2000)
        const bills = 14 + rnd(12)
        for (let b = 0; b < bills; b++) {
          const minute = Math.floor((b * 350) / bills) + rnd(8)
          clock = `${day} ${String(start + Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:${String(rnd(60)).padStart(2, '0')}`
          if (clock >= limit) break
          const lines = Array.from({ length: 1 + rnd(4) }, () => ({ tierId: pick(tiers).id, categoryId: rnd(5) ? pick(cats).id : null, qty: 1 + rnd(3), unitPrice: 0 }))
          const total = lines.reduce((s, l) => s + (tiers.find((t) => t.id === l.tierId)?.price ?? 0) * l.qty, 0)
          const how = rnd(10)
          const payment = how < 7 ? { cash: Math.ceil(total / 500) * 500, wallet: 0, card: 0 } : how < 9 ? { cash: 0, wallet: total, card: 0 } : { cash: 0, wallet: 0, card: total }
          const sale = completeSale(demo, c, { lines, discount: 0, payment, expectedTotal: total })
          if (rnd(60) === 0) createDemoReturn(demo, c, owner, getSale(db, sale.id))
        }
        if (d > 0) {
          clock = `${day} ${start + 6}:05:00`
          closeShift(demo, c, shift.id, shiftSummary(db, shift.id).expected_cash + pick([0, 0, 0, 0, -50, 20, -100]), '')
        }
      })
      clock = `${day} 21:50:00`
      if (d > 0 && d % 3 === 0) addExpense(demo, owner, { category: 'Tea/Food', amount: 300 + rnd(5) * 50, notes: '', expenseDate: day, fromDrawer: false })
      if (d === 28) addExpense(demo, owner, { category: 'Rent', amount: 60000, notes: 'Monthly rent', expenseDate: day, fromDrawer: false })
      if (d === 12) addExpense(demo, owner, { category: 'Electricity', amount: 18500, notes: 'IESCO bill', expenseDate: day, fromDrawer: false })
    }
    clock = ctx.now()
    adjust(demo, owner.id, { tierId: tiers[0].id, qty: -6, reason: 'damaged', notes: 'Broken in transit' })
  })()
}
