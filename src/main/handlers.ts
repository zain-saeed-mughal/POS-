/**
 * The whole IPC surface in one table. `role` is enforced in dispatch(), in the main process,
 * so a cashier is refused even when the UI is bypassed.
 */
import type { ApiResult, Channel, In, Out, SessionUser } from '@shared/types'
import { audit, type Ctx } from './context'
import { AppError, fail } from './errors'
import { returnSlip, saleReceipt, shiftSlip, testSlip, zReport } from './receipts'
import * as backup from './services/backup'
import * as cat from './services/catalog'
import { loadDemo } from './services/demo'
import * as exp from './services/expenses'
import * as rep from './services/reports'
import * as ret from './services/returns'
import * as sales from './services/sales'
import * as set from './services/settings'
import * as shifts from './services/shifts'
import * as stock from './services/stock'
import * as users from './services/users'
import * as v from './validate'

type Handler<K extends Channel> =
  | { role: 'public'; run(ctx: Ctx, input: In<K>): Out<K> | Promise<Out<K>> }
  | { role: 'user' | 'owner'; run(ctx: Ctx, input: In<K>, me: SessionUser): Out<K> | Promise<Out<K>> }

const pub = <K extends Channel>(run: (ctx: Ctx, input: In<K>) => Out<K> | Promise<Out<K>>): Handler<K> => ({ role: 'public', run })
const user = <K extends Channel>(run: (ctx: Ctx, input: In<K>, me: SessionUser) => Out<K> | Promise<Out<K>>): Handler<K> => ({ role: 'user', run })
const owner = <K extends Channel>(run: (ctx: Ctx, input: In<K>, me: SessionUser) => Out<K> | Promise<Out<K>>): Handler<K> => ({ role: 'owner', run })
/** For service functions that return nothing. */
const done = (_: void): null => null

async function print(ctx: Ctx, html: string): Promise<null> {
  const s = set.getSettings(ctx.db)
  await ctx.host.printHtml(html, { printer: s.printer_name, widthMm: s.receipt_width_mm })
  return null
}
/** Cashiers may print only their own bills and shifts. */
function mine(me: SessionUser, ownerId: number): void {
  if (me.role !== 'owner' && me.id !== ownerId) fail('err.forbidden')
}

export const handlers: { [K in Channel]: Handler<K> } = {
  'app.state': pub((ctx) => {
    const s = set.getSettings(ctx.db)
    return { needsSetup: users.needsSetup(ctx.db), user: ctx.session.user(), shopName: s.shop_name, language: s.language, isDev: ctx.host.isDev, version: ctx.host.version }
  }),
  'app.kiosk': user((ctx, i) => { ctx.host.setKiosk(v.bool(i.on)); return null }),

  'setup.complete': pub((ctx, i) => users.setup(ctx, i)),
  'setup.restore': pub(async (ctx) => {
    if (!users.needsSetup(ctx.db)) fail('err.alreadySetup')
    const path = await ctx.host.pickBackupFile()
    if (!path) return { started: false }
    await backup.restore(ctx, path, 'first-run setup')
    ctx.host.relaunch()
    return { started: true }
  }),

  'auth.users': pub((ctx) => users.loginUsers(ctx.db)),
  'auth.login': pub((ctx, i) => {
    const me = ctx.session.login(v.id(i.userId), i.pin)
    audit(ctx, me.id, 'login')
    return me
  }),
  'auth.logout': pub((ctx, i) => {
    const me = ctx.session.user()
    if (me) audit(ctx, me.id, v.oneOf(i.reason, ['logout', 'lock'] as const))
    ctx.session.end()
    ctx.host.setKiosk(false)
    return null
  }),
  'auth.approveDiscount': user((ctx, i) => {
    const amount = v.amount(i.amount, 1)
    const subtotal = v.amount(i.subtotal, 1)
    if (amount > subtotal) fail('err.discountTooBig')
    const by = ctx.session.ownerByPin(i.pin)
    return { token: ctx.session.approve(by.id, amount, subtotal), approver: by.name }
  }),

  'users.list': owner((ctx) => users.listUsers(ctx.db)),
  'users.save': owner((ctx, i, me) => done(users.saveUser(ctx, me, i))),
  'users.resetPin': owner((ctx, i, me) => done(users.resetPin(ctx, me, i.id, i.pin))),

  'settings.get': user((ctx) => set.getSettings(ctx.db)),
  'settings.save': owner((ctx, i, me) => set.saveSettings(ctx, me.id, i)),
  'settings.pickLogo': owner((ctx) => set.pickLogo(ctx)),
  'settings.removeLogo': owner((ctx) => set.removeLogo(ctx)),
  'settings.logo': owner((ctx) => set.logoDataUrl(ctx.db)),

  // Cashiers need the buttons, not what the goods cost.
  'tiers.list': user((ctx, i, me) => {
    const list = cat.listTiers(ctx.db, me.role === 'owner' && i.all)
    return me.role === 'owner' ? list : list.map((t) => ({ ...t, cost_price: 0 }))
  }),
  'tiers.save': owner((ctx, i, me) => done(cat.saveTier(ctx, me.id, i))),
  'tiers.order': owner((ctx, i) => done(cat.reorder(ctx.db, 'price_tiers', i.ids))),
  'tiers.delete': owner((ctx, i, me) => done(cat.deleteTier(ctx, me.id, i.id))),
  'categories.list': user((ctx, i) => cat.listCategories(ctx.db, i.all)),
  'categories.save': owner((ctx, i) => done(cat.saveCategory(ctx.db, i))),
  'categories.order': owner((ctx, i) => done(cat.reorder(ctx.db, 'categories', i.ids))),
  'categories.delete': owner((ctx, i) => done(cat.deleteCategory(ctx.db, i.id))),

  'shift.current': user((ctx, _, me) => shifts.currentShift(ctx.db, me.id)),
  'shift.open': user((ctx, i, me) => shifts.openShift(ctx, me, i.openingCash)),
  'shift.close': user((ctx, i, me) => shifts.closeShift(ctx, me, i.shiftId, i.counted, i.notes)),
  'shift.listOpen': owner((ctx) => shifts.openShifts(ctx.db)),
  'shift.mine': user((ctx, _, me) => shifts.closedShiftsOf(ctx.db, me.id)),

  'sales.complete': user((ctx, i, me) => sales.completeSale(ctx, me, i)),
  'sales.hold': user((ctx, i, me) => sales.holdSale(ctx, me, i)),
  'sales.held': user((ctx) => sales.heldBills(ctx.db)),
  'sales.recall': user((ctx, i, me) => hideCost(me, sales.recall(ctx.db, i.id))),
  'sales.discardHeld': user((ctx, i, me) => done(sales.discardHeld(ctx, me, i.id))),
  'sales.list': user((ctx, i, me) => sales.listSales(ctx.db, me, i)),
  'sales.get': user((ctx, i, me) => {
    const s = sales.getSale(ctx.db, i.id)
    mine(me, s.user_id)
    return hideCost(me, s)
  }),
  'sales.void': owner((ctx, i, me) => done(sales.voidSale(ctx, me, i.id, i.reason, i.ownerPin))),

  // A cashier may start a return; createReturn() refuses it without the owner's PIN.
  'returns.today': user((ctx) => ret.todaySales(ctx)),
  'returns.lookup': user((ctx, i, me) => hideCost(me, ret.lookup(ctx, i.invoiceNo))),
  'returns.quote': user((ctx, i) => {
    const q = ret.quote(ctx.db, i.saleId, i.items)
    return { lines: q.lines, total: q.total }
  }),
  'returns.create': user((ctx, i, me) => ret.createReturn(ctx, me, i)),

  'suppliers.list': owner((ctx) => stock.listSuppliers(ctx.db)),
  'suppliers.save': owner((ctx, i) => stock.saveSupplier(ctx, i)),
  'stock.purchase': owner((ctx, i, me) => stock.purchase(ctx, me.id, i)),
  'stock.purchases': owner((ctx, i) => stock.listPurchases(ctx.db, i)),
  'stock.adjust': owner((ctx, i, me) => done(stock.adjust(ctx, me.id, i))),
  'stock.adjustments': owner((ctx, i) => stock.listAdjustments(ctx.db, i)),
  'stock.applyCount': owner((ctx, i, me) => stock.applyCount(ctx, me.id, i.lines, i.notes)),

  // addExpense() itself checks the "cashiers can record petty cash" setting.
  'expenses.add': user((ctx, i, me) => exp.addExpense(ctx, me, i)),
  'expenses.list': user((ctx, i, me) => exp.listExpenses(ctx.db, me, i)),
  'expenses.delete': owner((ctx, i, me) => done(exp.deleteExpense(ctx, me.id, i.id))),

  'reports.summary': owner((ctx, i) => rep.summary(ctx.db, i)),
  'reports.tiers': owner((ctx, i) => rep.byTier(ctx.db, i)),
  'reports.categories': owner((ctx, i) => rep.byCategory(ctx.db, i)),
  'reports.profit': owner((ctx, i) => rep.profit(ctx.db, i)),
  'reports.cashiers': owner((ctx, i) => rep.cashiers(ctx.db, i)),
  'reports.hourly': owner((ctx, i) => rep.hourly(ctx.db, i)),
  'reports.dashboard': owner((ctx) => rep.dashboard(ctx)),
  'reports.export': owner(async (ctx, i) => ({ path: await ctx.host.saveExcel(i) })),

  'print.sale': user((ctx, i, me) => {
    const s = sales.getSale(ctx.db, i.saleId)
    mine(me, s.user_id)
    return print(ctx, saleReceipt(ctx.db, s.id, false))
  }),
  'print.reprint': user((ctx, i, me) => {
    const s = sales.getSale(ctx.db, i.saleId)
    mine(me, s.user_id)
    return print(ctx, saleReceipt(ctx.db, s.id, true))
  }),
  'print.last': user((ctx, _, me) => {
    const last = ctx.db.prepare("SELECT id FROM sales WHERE user_id = ? AND status = 'completed' ORDER BY created_at DESC, id DESC LIMIT 1").get(me.id) as { id: number } | undefined
    return last ? print(ctx, saleReceipt(ctx.db, last.id, true)) : fail('err.nothingToPrint')
  }),
  'print.return': user((ctx, i) => print(ctx, returnSlip(ctx.db, v.id(i.returnId)))),
  'print.shift': user((ctx, i, me) => {
    const s = shifts.shiftSummary(ctx.db, v.id(i.shiftId))
    mine(me, s.user_id)
    if (!s.closed_at && me.role !== 'owner') fail('err.forbidden') // would reveal the expected cash before counting
    return print(ctx, shiftSlip(ctx.db, s.id))
  }),
  'print.zreport': owner((ctx, i) => print(ctx, zReport(ctx.db, v.range(i), ctx.now()))),
  'print.test': owner((ctx) => print(ctx, testSlip(ctx.db, ctx.now()))),
  'print.printers': owner((ctx) => ctx.host.printers()),

  'backup.status': owner((ctx) => backup.status(ctx)),
  'backup.now': owner(async (ctx) => {
    const folder = await ctx.host.pickFolder()
    return { path: folder ? await backup.backupTo(ctx, folder) : null }
  }),
  'backup.pickFolder': owner(async (ctx, _, me) => {
    const folder = await ctx.host.pickFolder()
    if (folder) {
      await backup.backupTo(ctx, folder) // proves the folder can be written before relying on it
      set.putSettings(ctx.db, { backup_folder: folder })
      audit(ctx, me.id, 'settings_change', { backup_folder: folder })
    }
    return set.getSettings(ctx.db)
  }),
  'backup.pickFile': owner(async (ctx) => ({ path: await ctx.host.pickBackupFile() })),
  'backup.restore': owner(async (ctx, i) => {
    const by = ctx.session.ownerByPin(i.ownerPin)
    await backup.restore(ctx, v.text(i.path, 1000, true), by.name)
    ctx.host.relaunch()
    return { started: true }
  }),
  'audit.list': owner((ctx, i) => rep.listAudit(ctx.db, i)),
  'demo.load': owner((ctx, _, me) => done(loadDemo(ctx, me)))
}

function hideCost<T extends { items: { unit_cost: number }[] }>(me: SessionUser, sale: T): T {
  return me.role === 'owner' ? sale : { ...sale, items: sale.items.map((i) => ({ ...i, unit_cost: 0 })) }
}

/** Checks the caller's role, runs the handler, and turns every failure into a message the UI can show. */
export async function dispatch<K extends Channel>(ctx: Ctx, channel: K, input: In<K>): Promise<ApiResult<Out<K>>> {
  try {
    if (!Object.hasOwn(handlers, channel)) return { ok: false, error: { key: 'err.notFound' } }
    const h = handlers[channel] as Handler<K>
    if (h.role === 'public') return { ok: true, data: await h.run(ctx, input) }
    const me = ctx.session.user()
    if (!me) return { ok: false, error: { key: 'err.login' } }
    if (h.role === 'owner' && me.role !== 'owner') return { ok: false, error: { key: 'err.forbidden' } }
    return { ok: true, data: await h.run(ctx, input, me) }
  } catch (err) {
    if (err instanceof AppError) return { ok: false, error: { key: err.key, params: err.params } }
    ctx.log('error', `IPC ${channel} failed`, err)
    return { ok: false, error: { key: 'err.unexpected' } }
  }
}
