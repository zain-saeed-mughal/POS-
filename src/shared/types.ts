/** Types shared by the main process, the preload bridge and the React app. */
import type { StringKey } from './i18n'

export type Role = 'owner' | 'cashier'
export type PayMethod = 'cash' | 'wallet' | 'card'
export type Lang = 'en' | 'ur'
export type SaleStatus = 'completed' | 'held' | 'void'
export type AdjustReason = 'damaged' | 'lost' | 'count_correction' | 'other'

export interface SessionUser { id: number; name: string; username: string; role: Role }
export interface LoginUser { id: number; name: string; role: Role }
export interface UserRow extends SessionUser { is_active: number; created_at: string }

export interface Settings {
  shop_name: string; shop_address: string; shop_phone: string; receipt_footer: string
  logo_path: string; printer_name: string; receipt_width_mm: 58 | 80; auto_print: boolean
  categories_enabled: boolean; allow_negative_stock: boolean; return_days_limit: number
  backup_folder: string; auto_backup: boolean; invoice_prefix: string
  auto_lock_minutes: number; cashier_expenses: boolean; kiosk_sale: boolean; language: Lang
}

export interface AppState {
  needsSetup: boolean; user: SessionUser | null; shopName: string; language: Lang
  isDev: boolean; version: string
}

export interface Tier {
  id: number; label: string; price: number; cost_price: number; stock_qty: number
  low_stock_alert: number; shortcut_key: string | null; sort_order: number; color: string
  is_active: number; created_at: string
}
export interface TierInput {
  id?: number; label: string; price: number; cost_price: number; low_stock_alert: number
  shortcut_key: string | null; color: string; is_active: boolean
}
export interface Category { id: number; name: string; is_active: number; sort_order: number }
export interface Supplier { id: number; name: string; phone: string; notes: string; created_at: string }

export interface SetupInput {
  shop_name: string; shop_address: string; shop_phone: string
  owner_name: string; username: string; pin: string
  tiers: { label: string; price: number; cost_price: number }[]
}

/** Cash-drawer totals for one shift. */
export interface ShiftSummary {
  id: number; user_id: number; user_name: string; opened_at: string; closed_at: string | null
  opening_cash: number; bills: number; total_sales: number; discount: number
  cash_sales: number; wallet_sales: number; card_sales: number
  cash_refunds: number; other_refunds: number; cash_expenses: number
  expected_cash: number; closing_cash_counted: number | null; difference: number | null; notes: string
}
/** What a cashier may know about an open shift: never the expected cash before counting. */
export interface OpenShift { id: number; opened_at: string; opening_cash: number; user_id: number; user_name: string }

export interface SaleLineInput { tierId: number | null; categoryId: number | null; qty: number; unitPrice: number }
export interface Payment { cash: number; wallet: number; card: number }
export interface SaleInput {
  lines: SaleLineInput[]; discount: number; approvalToken?: string; heldId?: number
  payment: Payment
  /** Total shown to the customer. The sale is refused when it does not match the database prices. */
  expectedTotal: number
}
export interface HoldInput { lines: SaleLineInput[]; discount: number; approvalToken?: string; heldId?: number }
export interface SaleItem {
  id: number; sale_id: number; tier_id: number | null; category_id: number | null; category_name: string | null
  label: string; unit_price: number; unit_cost: number; qty: number; line_total: number; returned_qty: number
}
export interface SaleHead {
  id: number; invoice_no: string | null; shift_id: number | null; user_id: number; user_name: string
  subtotal: number; discount: number; total: number; paid_cash: number; paid_wallet: number; paid_card: number
  change_given: number; status: SaleStatus; created_at: string; refunded: number
  void_reason: string | null; voided_at: string | null
}
export interface SaleDetail extends SaleHead { items: SaleItem[] }
export interface SaleResult { id: number; invoiceNo: string; total: number; change: number }
export interface HeldBill { id: number; created_at: string; total: number; pieces: number; user_name: string }

export interface ReturnInput {
  saleId: number; items: { saleItemId: number; qty: number }[]; reason: string
  refundMethod: PayMethod; ownerPin: string; overrideDays: boolean
}
export interface ReturnResult { id: number; returnNo: string; refund: number }
export interface ReturnQuote { saleItemId: number; amount: number }
export interface ReturnLookup extends SaleDetail { ageDays: number; daysLimit: number; tooOld: boolean }

export interface PurchaseInput {
  supplierId: number | null; purchaseDate: string; notes: string
  items: { tierId: number; qty: number; cost: number }[]
}
export interface PurchaseRow {
  id: number; purchase_date: string; supplier_name: string | null; total_amount: number; pieces: number
  notes: string; created_at: string; detail: string
}
export interface AdjustmentRow {
  id: number; tier_label: string; qty_change: number; reason: AdjustReason; notes: string
  user_name: string; created_at: string
}
export interface CountLine { tierId: number; systemQty: number; counted: number }

export interface ExpenseInput { category: string; amount: number; notes: string; expenseDate: string; fromDrawer: boolean }
export interface ExpenseRow {
  id: number; category: string; amount: number; notes: string; expense_date: string
  user_name: string; from_drawer: number; created_at: string
}

export interface Range { from: string; to: string }
export interface SalesSummary {
  bills: number; gross: number; discount: number; total: number; average: number; returns: number; net: number
  cash: number; wallet: number; card: number; refund_cash: number; refund_wallet: number; refund_card: number
}
export interface ProfitReport {
  net_sales: number; cogs: number; gross_profit: number; expenses: number; net_profit: number
  /** Revenue from lines sold without a cost price; profit is overstated by their real cost. */
  uncosted_sales: number; expense_by_category: { category: string; amount: number }[]
}
export interface GroupRow { id: number | null; label: string; qty: number; revenue: number; returned_qty: number; returned: number }
export interface CashierRow { user_id: number; name: string; bills: number; sales: number; discount: number; returns: number }
export interface CashierReport { cashiers: CashierRow[]; shifts: ShiftSummary[] }
export interface HourRow { hour: number; bills: number; sales: number }
export interface Dashboard {
  sales: number; bills: number; profit: number; cash_in_drawer: number; open_shifts: number; low_stock: number
  week: { date: string; sales: number }[]; top: GroupRow[]
}
export interface SalesQuery { from: string; to: string; search: string; status: 'all' | 'completed' | 'void'; offset: number }
export interface Page<T> { rows: T[]; total: number }

export interface AuditRow { id: number; user_name: string | null; action: string; details_json: string; created_at: string }
export interface AuditQuery { from: string; to: string; action: string; userId: number | null; offset: number }
export interface BackupFile { path: string; name: string; size: number; modified: string }
export interface BackupStatus { folder: string; files: BackupFile[]; last: string | null; lastError: string | null }
export interface Printer { name: string; displayName: string; isDefault: boolean }
export interface ExportInput { filename: string; sheets: { name: string; rows: (string | number)[][] }[] }

/** Every IPC channel: [input, output]. Preload and main are both typed from this map. */
export interface ApiMap {
  'app.state': [void, AppState]
  'app.kiosk': [{ on: boolean }, null]
  'setup.complete': [SetupInput, SessionUser]
  'setup.restore': [void, { started: boolean }]
  'auth.users': [void, LoginUser[]]
  'auth.login': [{ userId: number; pin: string }, SessionUser]
  'auth.logout': [{ reason: 'logout' | 'lock' }, null]
  'auth.approveDiscount': [{ pin: string; amount: number; subtotal: number }, { token: string; approver: string }]
  'users.list': [void, UserRow[]]
  'users.save': [{ id?: number; name: string; username: string; role: Role; is_active: boolean; pin?: string }, null]
  'users.resetPin': [{ id: number; pin: string }, null]
  'settings.get': [void, Settings]
  'settings.save': [Partial<Settings>, Settings]
  'settings.pickLogo': [void, Settings]
  'settings.removeLogo': [void, Settings]
  'settings.logo': [void, string | null]
  'tiers.list': [{ all: boolean }, Tier[]]
  'tiers.save': [TierInput, null]
  'tiers.order': [{ ids: number[] }, null]
  'tiers.delete': [{ id: number }, null]
  'categories.list': [{ all: boolean }, Category[]]
  'categories.save': [{ id?: number; name: string; is_active: boolean }, null]
  'categories.order': [{ ids: number[] }, null]
  'categories.delete': [{ id: number }, null]
  'shift.current': [void, OpenShift | null]
  'shift.open': [{ openingCash: number }, OpenShift]
  'shift.close': [{ shiftId: number; counted: number; notes: string }, ShiftSummary]
  'shift.listOpen': [void, ShiftSummary[]]
  'shift.mine': [void, ShiftSummary[]]
  'sales.complete': [SaleInput, SaleResult]
  'sales.hold': [HoldInput, { id: number }]
  'sales.held': [void, HeldBill[]]
  'sales.recall': [{ id: number }, SaleDetail]
  'sales.discardHeld': [{ id: number }, null]
  'sales.list': [SalesQuery, Page<SaleHead>]
  'sales.get': [{ id: number }, SaleDetail]
  'sales.void': [{ id: number; reason: string; ownerPin: string }, null]
  'returns.today': [void, SaleHead[]]
  'returns.lookup': [{ invoiceNo: string }, ReturnLookup]
  'returns.quote': [{ saleId: number; items: { saleItemId: number; qty: number }[] }, { lines: ReturnQuote[]; total: number }]
  'returns.create': [ReturnInput, ReturnResult]
  'suppliers.list': [void, Supplier[]]
  'suppliers.save': [{ name: string; phone: string; notes: string }, Supplier]
  'stock.purchase': [PurchaseInput, { id: number; total: number }]
  'stock.purchases': [Range, PurchaseRow[]]
  'stock.adjust': [{ tierId: number; qty: number; reason: AdjustReason; notes: string }, null]
  'stock.adjustments': [Range, AdjustmentRow[]]
  'stock.applyCount': [{ lines: CountLine[]; notes: string }, { corrected: number }]
  'expenses.add': [ExpenseInput, { id: number }]
  'expenses.list': [Range, ExpenseRow[]]
  'expenses.delete': [{ id: number }, null]
  'reports.summary': [Range, SalesSummary]
  'reports.tiers': [Range, GroupRow[]]
  'reports.categories': [Range, GroupRow[]]
  'reports.profit': [Range, ProfitReport]
  'reports.cashiers': [Range, CashierReport]
  'reports.hourly': [Range, HourRow[]]
  'reports.dashboard': [void, Dashboard]
  'reports.export': [ExportInput, { path: string | null }]
  'print.sale': [{ saleId: number }, null]
  'print.reprint': [{ saleId: number }, null]
  'print.last': [void, null]
  'print.return': [{ returnId: number }, null]
  'print.shift': [{ shiftId: number }, null]
  'print.zreport': [Range, null]
  'print.test': [void, null]
  'print.printers': [void, Printer[]]
  'backup.status': [void, BackupStatus]
  'backup.now': [void, { path: string | null }]
  'backup.pickFolder': [void, Settings]
  'backup.pickFile': [void, { path: string | null }]
  'backup.restore': [{ path: string; ownerPin: string }, { started: boolean }]
  'audit.list': [AuditQuery, Page<AuditRow>]
  'demo.load': [void, null]
}
export type Channel = keyof ApiMap
export type In<K extends Channel> = ApiMap[K][0]
export type Out<K extends Channel> = ApiMap[K][1]

export interface ApiError { key: StringKey; params?: Record<string, string | number> }
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError }
export interface PosBridge { invoke<K extends Channel>(channel: K, input: In<K>): Promise<ApiResult<Out<K>>> }
