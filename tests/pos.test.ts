import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Channel, In, Out, SaleLineInput, Settings } from '../src/shared/types'
import { Session, type Ctx, type Host } from '../src/main/context'
import { openDatabase } from '../src/main/db'
import { dispatch, handlers } from '../src/main/handlers'
import { saleReceipt, shiftSlip } from '../src/main/receipts'
import { autoBackup, listBackups } from '../src/main/services/backup'

const OWNER_PIN = '9876'
const CASHIER_PIN = '1111'

/** A fresh shop: owner, one cashier (Ali), tiers 100/150/199 with costs 60/90/120 and 100 pieces each. */
async function shop() {
  const dir = mkdtempSync(join(tmpdir(), 'pos-'))
  let clock = '2026-12-17 11:00:00'
  const box: { printed: string[]; pick: string | null; relaunched: number } = { printed: [], pick: null, relaunched: 0 }
  const host: Host = {
    isDev: true, version: 't', dataDir: dir, setKiosk: () => {}, pickImage: async () => null, pickFolder: async () => box.pick, pickBackupFile: async () => box.pick,
    saveExcel: async () => null, printHtml: async (h) => { box.printed.push(h) }, printers: async () => [], relaunch: () => { box.relaunched++ }
  }
  const db = openDatabase(join(dir, 'pos.db'))
  const ctx: Ctx = { db, host, now: () => clock, log: () => {}, session: new Session(() => ctx.db) }
  const call = <K extends Channel>(k: K, i: In<K>) => dispatch(ctx, k, i)
  const ok = async <K extends Channel>(k: K, i: In<K>): Promise<Out<K>> => {
    const r = await call(k, i)
    if (!r.ok) throw new Error(`${k}: ${r.error.key} ${JSON.stringify(r.error.params ?? {})}`)
    return r.data
  }
  const err = async <K extends Channel>(k: K, i: In<K>): Promise<string> => {
    const r = await call(k, i)
    return r.ok ? 'OK' : r.error.key
  }
  await ok('setup.complete', {
    shop_name: 'Test <Shop>', shop_address: 'G-9', shop_phone: '051', owner_name: 'Sana', username: 'sana', pin: OWNER_PIN,
    tiers: [{ label: 'Rs 100', price: 100, cost_price: 0 }, { label: 'Rs 150', price: 150, cost_price: 0 }, { label: 'Rs 199', price: 199, cost_price: 0 }]
  })
  await ok('users.save', { name: 'Ali', username: 'ali', role: 'cashier', is_active: true, pin: CASHIER_PIN })
  const [t1, t2, t3] = (await ok('tiers.list', { all: true })).map((t) => t.id)
  await ok('stock.purchase', { supplierId: null, purchaseDate: '2026-12-16', notes: '', items: [{ tierId: t1, qty: 100, cost: 60 }, { tierId: t2, qty: 100, cost: 90 }, { tierId: t3, qty: 100, cost: 120 }] })
  const users = await ok('auth.users', undefined)
  const ownerId = users.find((u) => u.role === 'owner')!.id
  const aliId = users.find((u) => u.role === 'cashier')!.id
  const asOwner = () => ok('auth.login', { userId: ownerId, pin: OWNER_PIN })
  const asAli = () => ok('auth.login', { userId: aliId, pin: CASHIER_PIN })
  const line = (tierId: number | null, qty: number, unitPrice = 0): SaleLineInput => ({ tierId, qty, unitPrice, categoryId: null })
  const sell = (lines: SaleLineInput[], total: number, p: Partial<In<'sales.complete'>> = {}) =>
    ok('sales.complete', { lines, discount: 0, expectedTotal: total, payment: { cash: total, wallet: 0, card: 0 }, ...p })
  const stock = async (id: number) => (db.prepare('SELECT stock_qty n FROM price_tiers WHERE id=?').get(id) as { n: number }).n
  const settings = (p: Partial<Settings>) => ok('settings.save', p)
  return { dir, ctx, db, box, call, ok, err, t1, t2, t3, ownerId, aliId, asOwner, asAli, line, sell, stock, settings, at: (s: string) => { clock = s } }
}
const today = { from: '2026-12-17', to: '2026-12-17' }

test('a full day by hand: stock, profit, payments and shift cash all agree', async () => {
  const s = await shop()
  await s.asAli()
  assert.equal(await s.err('sales.complete', { lines: [s.line(s.t1, 1)], discount: 0, expectedTotal: 100, payment: { cash: 100, wallet: 0, card: 0 } }), 'err.noShift')
  await s.ok('shift.open', { openingCash: 1000 })
  const shift = (await s.ok('shift.current', undefined))!

  // Sale 1: 2×100 + 1×199 = 399, paid 500 cash → 101 change
  const a = await s.sell([s.line(s.t1, 2), s.line(s.t3, 1)], 399, { payment: { cash: 500, wallet: 0, card: 0 } })
  assert.deepEqual([a.invoiceNo, a.change], ['DS-261217-0001', 101])
  // Sale 2: 4×150 = 600 − 50 discount = 550, split 200 cash + 350 wallet
  const ap = await s.ok('auth.approveDiscount', { pin: OWNER_PIN, amount: 50, subtotal: 600 })
  const b = await s.sell([s.line(s.t2, 4)], 550, { discount: 50, approvalToken: ap.token, payment: { cash: 200, wallet: 350, card: 0 } })
  // Sale 3: custom 75, by card
  await s.sell([s.line(null, 1, 75)], 75, { payment: { cash: 0, wallet: 0, card: 75 } })
  // Return 1 of the 4×150: 550/4 = 137.5 → 137 cash
  const bill = await s.ok('sales.get', { id: b.id })
  const r = await s.ok('returns.create', { saleId: b.id, items: [{ saleItemId: bill.items[0].id, qty: 1 }], reason: 'broken', refundMethod: 'cash', ownerPin: OWNER_PIN, overrideDays: false })
  assert.equal(r.refund, 137)

  await s.asOwner()
  await s.ok('expenses.add', { category: 'Tea/Food', amount: 80, notes: '', expenseDate: '2026-12-17', fromDrawer: true })
  await s.ok('expenses.add', { category: 'Rent', amount: 100, notes: '', expenseDate: '2026-12-17', fromDrawer: false })

  assert.deepEqual([await s.stock(s.t1), await s.stock(s.t2), await s.stock(s.t3)], [98, 97, 99])
  const sum = await s.ok('reports.summary', today)
  assert.deepEqual([sum.bills, sum.gross, sum.discount, sum.total, sum.returns, sum.net], [3, 1074, 50, 1024, 137, 887])
  assert.deepEqual([sum.cash, sum.wallet, sum.card], [599, 350, 75])
  assert.equal(sum.cash + sum.wallet + sum.card, sum.total)
  // Cost: 2×60 + 120 + 4×90 − 1×90 = 510 → 887 − 510 − 180 = 197
  const p = await s.ok('reports.profit', today)
  assert.deepEqual([p.net_sales, p.cogs, p.expenses, p.net_profit, p.uncosted_sales], [887, 510, 180, 197, 75])
  const tiers = await s.ok('reports.tiers', today)
  assert.equal(tiers.reduce((n, t) => n + t.revenue, 0), sum.gross)
  assert.equal(tiers.find((t) => t.id === s.t2)!.returned, 137)
  assert.equal(tiers.at(-1)!.label, 'Custom price')

  // Drawer: 1000 + 399 + 200 − 137 − 80 = 1382
  await s.asAli()
  const z = await s.ok('shift.close', { shiftId: shift.id, counted: 1350, notes: '' })
  assert.deepEqual([z.expected_cash, z.difference, z.bills, z.total_sales], [1382, -32, 3, 1024])
  assert.match(shiftSlip(s.db, shift.id), /SHORT/)
  assert.equal(await s.err('shift.close', { shiftId: shift.id, counted: 1, notes: '' }), 'err.shiftClosed')
})

test('every owner-only channel refuses a cashier, and every private channel refuses a logged-out caller', async () => {
  const s = await shop()
  await s.asAli()
  const open: string[] = []
  for (const [k, h] of Object.entries(handlers)) {
    if (h.role === 'owner') assert.equal(await s.err(k as Channel, {} as never), 'err.forbidden', k)
    else open.push(k)
  }
  for (const area of ['reports.', 'stock.', 'users.', 'backup.', 'audit.', 'suppliers.', 'demo.']) assert.ok(!open.some((k) => k.startsWith(area)), area)
  for (const k of ['settings.save', 'tiers.save', 'sales.void', 'shift.listOpen', 'print.zreport']) assert.ok(!open.includes(k), k)
  assert.ok((await s.ok('tiers.list', { all: true })).every((t) => t.cost_price === 0), 'cost prices are hidden from cashiers')
  await s.ok('auth.logout', { reason: 'logout' })
  for (const [k, h] of Object.entries(handlers)) if (h.role !== 'public') assert.equal(await s.err(k as Channel, {} as never), 'err.login', k)
  assert.equal(await s.err('toString' as Channel, undefined as never), 'err.notFound')
})

test('a cashier cannot discount, return or record expenses without the owner', async () => {
  const s = await shop()
  await s.asAli()
  await s.ok('shift.open', { openingCash: 0 })
  const sale = { lines: [s.line(s.t1, 5)], discount: 100, expectedTotal: 400, payment: { cash: 400, wallet: 0, card: 0 } }
  assert.equal(await s.err('sales.complete', sale), 'err.needApproval')
  assert.equal(await s.err('sales.complete', { ...sale, approvalToken: 'fake' }), 'err.needApproval')
  assert.equal(await s.err('auth.approveDiscount', { pin: CASHIER_PIN, amount: 100, subtotal: 500 }), 'err.badPin')
  const { token } = await s.ok('auth.approveDiscount', { pin: OWNER_PIN, amount: 100, subtotal: 500 })
  assert.equal(await s.err('sales.complete', { ...sale, discount: 200, expectedTotal: 300, approvalToken: token }), 'err.needApproval', 'more than approved')
  assert.equal(await s.err('sales.complete', { ...sale, lines: [s.line(s.t1, 2)], expectedTotal: 100, approvalToken: token }), 'err.needApproval', 'smaller bill')
  const done = await s.ok('sales.complete', { ...sale, approvalToken: token })
  assert.equal(await s.err('sales.complete', { ...sale, approvalToken: token }), 'err.needApproval', 'single use')
  const item = (await s.ok('sales.get', { id: done.id })).items[0].id
  assert.equal(await s.err('returns.create', { saleId: done.id, items: [{ saleItemId: item, qty: 1 }], reason: 'x', refundMethod: 'cash', ownerPin: CASHIER_PIN, overrideDays: false }), 'err.badPin')
  const exp = { category: 'Other', amount: 10, notes: '', expenseDate: '2026-12-01', fromDrawer: false }
  assert.equal(await s.err('expenses.add', exp), 'err.forbidden')
  await s.asOwner(); await s.settings({ cashier_expenses: true }); await s.asAli()
  await s.ok('expenses.add', exp)
  const [row] = await s.ok('expenses.list', today)
  assert.deepEqual([row.expense_date, row.from_drawer], ['2026-12-17', 1], 'cashier petty cash is always today, from the drawer')
})

test('wrong PINs are slowed down', async () => {
  const s = await shop()
  for (let i = 0; i < 5; i++) assert.equal(await s.err('auth.login', { userId: s.aliId, pin: '0000' }), 'err.badPin')
  assert.equal(await s.err('auth.login', { userId: s.aliId, pin: CASHIER_PIN }), 'err.tooManyTries')
  await s.asOwner()
})

test('prices come from the database, not from the screen', async () => {
  const s = await shop()
  await s.asAli(); await s.ok('shift.open', { openingCash: 0 })
  const base = { discount: 0, payment: { cash: 1000, wallet: 0, card: 0 } }
  assert.equal(await s.err('sales.complete', { ...base, lines: [s.line(s.t3, 1, 1)], expectedTotal: 1 }), 'err.priceChanged')
  assert.equal(await s.err('sales.complete', { ...base, lines: [s.line(s.t1, -1)], expectedTotal: -100 }), 'err.number')
  assert.equal(await s.err('sales.complete', { ...base, lines: [s.line(s.t1, 1.5)], expectedTotal: 150 }), 'err.number')
  assert.equal(await s.err('sales.complete', { ...base, lines: [], expectedTotal: 0 }), 'err.emptyList')
  assert.equal(await s.err('sales.complete', { ...base, lines: [s.line(s.t1, 1)], expectedTotal: 100, payment: { cash: 50, wallet: 0, card: 0 } }), 'err.underpaid')
  assert.equal(await s.err('sales.complete', { ...base, lines: [s.line(s.t1, 1)], expectedTotal: 100, payment: { cash: 0, wallet: 200, card: 0 } }), 'err.overpaid')
  assert.equal(await s.stock(s.t1), 100, 'refused sales leave stock alone')
})

test('later cost changes do not rewrite past profit', async () => {
  const s = await shop()
  await s.asAli(); await s.ok('shift.open', { openingCash: 0 }); await s.sell([s.line(s.t1, 10)], 1000)
  await s.asOwner()
  await s.ok('stock.purchase', { supplierId: null, purchaseDate: '2026-12-17', notes: '', items: [{ tierId: s.t1, qty: 10, cost: 95 }] })
  assert.equal((await s.ok('reports.profit', today)).cogs, 600)
  assert.equal((await s.ok('tiers.list', { all: true }))[0].cost_price, 95)
  assert.equal(await s.stock(s.t1), 100)
})

test('returning a discounted bill piece by piece refunds exactly what was paid', async () => {
  const s = await shop()
  await s.asOwner(); await s.ok('shift.open', { openingCash: 5000 })
  const { token } = await s.ok('auth.approveDiscount', { pin: OWNER_PIN, amount: 37, subtotal: 898 })
  const sale = await s.sell([s.line(s.t1, 3), s.line(s.t3, 2), s.line(null, 2, 100)], 861, { discount: 37, approvalToken: token })
  const bill = await s.ok('sales.get', { id: sale.id })
  let back = 0
  for (const i of bill.items) for (let n = 0; n < i.qty; n++) {
    back += (await s.ok('returns.create', { saleId: sale.id, items: [{ saleItemId: i.id, qty: 1 }], reason: 'x', refundMethod: 'cash', ownerPin: OWNER_PIN, overrideDays: false })).refund
  }
  assert.equal(back, 861)
  assert.deepEqual([await s.stock(s.t1), await s.stock(s.t3)], [100, 100])
  assert.equal(await s.err('returns.create', { saleId: sale.id, items: [{ saleItemId: bill.items[0].id, qty: 1 }], reason: 'x', refundMethod: 'cash', ownerPin: OWNER_PIN, overrideDays: false }), 'err.allReturned')
  const p = await s.ok('reports.profit', today)
  assert.deepEqual([p.net_sales, p.cogs], [0, 0])
  assert.equal(await s.err('sales.void', { id: sale.id, reason: 'x', ownerPin: OWNER_PIN }), 'err.hasReturns')
})

test('old bills need the owner to override the day limit', async () => {
  const s = await shop()
  await s.asAli(); await s.ok('shift.open', { openingCash: 0 })
  const sale = await s.sell([s.line(s.t1, 1)], 100)
  s.at('2026-12-21 00:05:00')
  const found = await s.ok('returns.lookup', { invoiceNo: sale.invoiceNo.toLowerCase() })
  assert.deepEqual([found.ageDays, found.tooOld], [4, true])
  const r = { saleId: sale.id, items: [{ saleItemId: found.items[0].id, qty: 1 }], reason: 'x', refundMethod: 'cash' as const, ownerPin: OWNER_PIN, overrideDays: false }
  assert.equal(await s.err('returns.create', r), 'err.returnTooOld')
  await s.ok('returns.create', { ...r, overrideDays: true })
})

test('void restores stock and cash, only while the shift is open', async () => {
  const s = await shop()
  await s.asAli(); const sh = await s.ok('shift.open', { openingCash: 500 })
  const a = await s.sell([s.line(s.t1, 3)], 300)
  const b = await s.sell([s.line(s.t1, 1)], 100)
  await s.asOwner()
  await s.ok('sales.void', { id: a.id, reason: 'mistake', ownerPin: OWNER_PIN })
  assert.equal(await s.stock(s.t1), 99)
  assert.equal(await s.err('sales.void', { id: a.id, reason: 'again', ownerPin: OWNER_PIN }), 'err.notCompleted')
  assert.equal((await s.ok('reports.summary', today)).net, 100)
  const z = await s.ok('shift.close', { shiftId: sh.id, counted: 600, notes: '' })
  assert.deepEqual([z.expected_cash, z.difference], [600, 0])
  assert.equal(await s.err('sales.void', { id: b.id, reason: 'late', ownerPin: OWNER_PIN }), 'err.voidShiftClosed')
  assert.equal((await s.ok('sales.list', { ...today, search: '', status: 'void', offset: 0 })).total, 1, 'void bills stay in the history')
})

test('held bills: no stock or invoice until paid, discount approval survives, nothing is double counted', async () => {
  const s = await shop()
  await s.asAli(); await s.ok('shift.open', { openingCash: 0 })
  const { token } = await s.ok('auth.approveDiscount', { pin: OWNER_PIN, amount: 20, subtotal: 200 })
  const { id } = await s.ok('sales.hold', { lines: [s.line(s.t1, 2)], discount: 20, approvalToken: token })
  const other = await s.ok('sales.hold', { lines: [s.line(s.t2, 1)], discount: 0 })
  assert.equal(await s.stock(s.t1), 100)
  assert.deepEqual((await s.ok('sales.held', undefined)).map((h) => h.total), [180, 150])
  assert.equal((await s.ok('sales.recall', { id })).items.length, 1)
  const paid = await s.sell([s.line(s.t1, 3)], 280, { discount: 20, heldId: id })
  assert.deepEqual([paid.invoiceNo, await s.stock(s.t1)], ['DS-261217-0001', 97])
  assert.equal(await s.err('sales.complete', { lines: [s.line(s.t1, 1)], discount: 0, heldId: id, expectedTotal: 100, payment: { cash: 100, wallet: 0, card: 0 } }), 'err.heldGone')
  await s.ok('sales.discardHeld', { id: other.id })
  assert.equal((await s.ok('sales.held', undefined)).length, 0)
  await s.asOwner()
  assert.equal((await s.ok('reports.summary', today)).bills, 1)
})

test('negative stock: allowed with the setting on, blocked with it off', async () => {
  const s = await shop()
  await s.ok('shift.open', { openingCash: 0 })
  await s.sell([s.line(s.t1, 101)], 10100)
  assert.equal(await s.stock(s.t1), -1)
  await s.settings({ allow_negative_stock: false })
  assert.equal(await s.err('sales.complete', { lines: [s.line(s.t2, 60), s.line(s.t2, 41)], discount: 0, expectedTotal: 15150, payment: { cash: 15150, wallet: 0, card: 0 } }), 'err.noStock')
  assert.equal(await s.err('stock.adjust', { tierId: s.t2, qty: -101, reason: 'lost', notes: '' }), 'err.noStock')
  await s.ok('stock.applyCount', { lines: [{ tierId: s.t1, systemQty: -1, counted: 40 }, { tierId: s.t2, systemQty: 100, counted: 100 }], notes: '' })
  assert.deepEqual([await s.stock(s.t1), (await s.ok('stock.adjustments', today)).length], [40, 1])
  assert.equal(await s.err('stock.applyCount', { lines: [{ tierId: s.t1, systemQty: 39, counted: 1 }], notes: '' }), 'err.stockMoved')
})

test('invoice numbers restart each day and pass 9999', async () => {
  const s = await shop()
  await s.ok('shift.open', { openingCash: 0 })
  const one = () => s.sell([s.line(s.t1, 1)], 100)
  const a = await one()
  s.db.prepare("UPDATE sales SET invoice_no='DS-261217-9999' WHERE id=?").run(a.id)
  assert.equal((await one()).invoiceNo, 'DS-261217-10000')
  assert.equal((await one()).invoiceNo, 'DS-261217-10001')
  s.at('2026-12-18 00:00:00')
  assert.equal((await one()).invoiceNo, 'DS-261218-0001')
})

test('user rules: no self-lockout, unique usernames, deactivated users are out at once', async () => {
  const s = await shop()
  assert.equal(await s.err('users.save', { id: s.ownerId, name: 'Sana', username: 'sana', role: 'cashier', is_active: true }), 'err.selfLockout')
  assert.equal(await s.err('users.save', { name: 'X', username: 'ALI', role: 'cashier', is_active: true, pin: '1234' }), 'err.usernameTaken')
  assert.equal(await s.err('users.save', { name: 'X', username: 'x', role: 'cashier', is_active: true, pin: '12' }), 'err.pinFormat')
  await s.asAli()
  s.db.prepare('UPDATE users SET is_active=0 WHERE id=?').run(s.aliId)
  assert.equal(await s.err('shift.current', undefined), 'err.login')
  assert.equal(await s.err('setup.complete', {} as never), 'err.alreadySetup')
})

test('receipts escape text, mark reprints, and a cashier prints only their own', async () => {
  const s = await shop()
  await s.ok('shift.open', { openingCash: 0 })
  const sale = await s.sell([s.line(s.t1, 1)], 100)
  assert.match(saleReceipt(s.db, sale.id, false), /Test &#60;Shop&#62;/)
  await s.ok('print.reprint', { saleId: sale.id })
  assert.match(s.box.printed[0], /REPRINT/)
  assert.doesNotMatch(s.box.printed[0], /tax/i)
  await s.asAli()
  assert.equal(await s.err('print.sale', { saleId: sale.id }), 'err.forbidden')
  assert.equal(await s.err('sales.get', { id: sale.id }), 'err.forbidden')
})

test('backup keeps 30 files; restore brings data back and refuses junk', async () => {
  const s = await shop()
  await s.ok('shift.open', { openingCash: 0 })
  await s.sell([s.line(s.t1, 1)], 100)
  for (let i = 0; i < 32; i++) { s.at(`2026-12-17 12:${String(i).padStart(2, '0')}:00`); await autoBackup(s.ctx) }
  s.at('2026-12-17 12:31:07'); await autoBackup(s.ctx)
  const files = listBackups(join(s.dir, 'backups'))
  assert.deepEqual([files.length, files[0].name, files[1].name], [30, 'pos-backup-2026-12-17_123107.db', 'pos-backup-2026-12-17_1231.db'])
  await s.sell([s.line(s.t1, 1)], 100)
  const junk = join(s.dir, 'junk.db'); writeFileSync(junk, 'not a database')
  assert.equal(await s.err('backup.restore', { path: junk, ownerPin: OWNER_PIN }), 'err.badBackup')
  assert.equal(await s.err('backup.restore', { path: files[0].path, ownerPin: '0000' }), 'err.badPin')
  assert.equal((await s.ok('reports.summary', today)).bills, 2, 'a refused restore changes nothing')
  await s.ok('backup.restore', { path: files[0].path, ownerPin: OWNER_PIN })
  assert.equal(s.box.relaunched, 1)
  const db = openDatabase(join(s.dir, 'pos.db'))
  assert.equal((db.prepare('SELECT COUNT(*) n FROM sales').get() as { n: number }).n, 1)
  assert.ok(db.prepare("SELECT 1 FROM audit_log WHERE action='restore'").get())
  assert.ok(readdirSync(s.dir).some((f) => f.startsWith('pos-before-restore-')))
})

test('demo data is consistent: stock and payments reconcile over 30 days', async () => {
  const s = await shop()
  await s.ok('demo.load', undefined)
  assert.equal(await s.err('demo.load', undefined), 'err.demo')
  const all = { from: '2026-11-01', to: '2026-12-17' }
  const sum = await s.ok('reports.summary', all)
  assert.ok(sum.bills > 600)
  assert.equal(sum.cash + sum.wallet + sum.card, sum.total)
  const bad = s.db.prepare(`SELECT t.id FROM price_tiers t WHERE t.stock_qty <>
      (SELECT COALESCE(SUM(qty),0) FROM purchase_items WHERE tier_id=t.id) + (SELECT COALESCE(SUM(qty_change),0) FROM stock_adjustments WHERE tier_id=t.id)
    - (SELECT COALESCE(SUM(i.qty),0) FROM sale_items i JOIN sales x ON x.id=i.sale_id WHERE i.tier_id=t.id AND x.status='completed')
    + (SELECT COALESCE(SUM(r.qty),0) FROM return_items r JOIN sale_items i ON i.id=r.sale_item_id WHERE i.tier_id=t.id)`).all()
  assert.deepEqual(bad, [])
  const d = await s.ok('reports.dashboard', undefined)
  assert.equal(d.week.length, 7)
  assert.equal((await s.ok('reports.cashiers', all)).cashiers.reduce((n, c) => n + c.sales, 0), sum.total)
})
