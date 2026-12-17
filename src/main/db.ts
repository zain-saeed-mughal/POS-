import Database from 'better-sqlite3'
import { karachiStamp } from '@shared/format'

export type DB = Database.Database

/** Append only: never edit a migration that has shipped, add a new one. */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE users(
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE COLLATE NOCASE, pin_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('owner','cashier')), is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);

  CREATE TABLE price_tiers(
    id INTEGER PRIMARY KEY, label TEXT NOT NULL, price INTEGER NOT NULL CHECK(price > 0),
    cost_price INTEGER NOT NULL DEFAULT 0 CHECK(cost_price >= 0), stock_qty INTEGER NOT NULL DEFAULT 0,
    low_stock_alert INTEGER NOT NULL DEFAULT 20, shortcut_key TEXT, sort_order INTEGER NOT NULL DEFAULT 0,
    color TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);

  CREATE TABLE categories(
    id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0);

  CREATE TABLE suppliers(
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);

  CREATE TABLE purchases(
    id INTEGER PRIMARY KEY, supplier_id INTEGER REFERENCES suppliers(id), purchase_date TEXT NOT NULL,
    total_amount INTEGER NOT NULL, notes TEXT NOT NULL DEFAULT '', created_by INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL);
  CREATE TABLE purchase_items(
    id INTEGER PRIMARY KEY, purchase_id INTEGER NOT NULL REFERENCES purchases(id), tier_id INTEGER NOT NULL REFERENCES price_tiers(id),
    qty INTEGER NOT NULL CHECK(qty > 0), cost_per_piece INTEGER NOT NULL, line_total INTEGER NOT NULL);

  CREATE TABLE shifts(
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), opened_at TEXT NOT NULL, opening_cash INTEGER NOT NULL,
    closed_at TEXT, closing_cash_counted INTEGER, expected_cash INTEGER, difference INTEGER, notes TEXT NOT NULL DEFAULT '');
  CREATE UNIQUE INDEX one_open_shift_per_user ON shifts(user_id) WHERE closed_at IS NULL;

  -- paid_cash is the cash handed over; the drawer keeps paid_cash - change_given.
  -- Held bills have no invoice number until they are paid.
  CREATE TABLE sales(
    id INTEGER PRIMARY KEY, invoice_no TEXT UNIQUE, shift_id INTEGER REFERENCES shifts(id), user_id INTEGER NOT NULL REFERENCES users(id),
    subtotal INTEGER NOT NULL, discount INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL,
    paid_cash INTEGER NOT NULL DEFAULT 0, paid_wallet INTEGER NOT NULL DEFAULT 0, paid_card INTEGER NOT NULL DEFAULT 0,
    change_given INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL CHECK(status IN ('completed','held','void')),
    discount_approved_by INTEGER REFERENCES users(id), voided_by INTEGER REFERENCES users(id), voided_at TEXT, void_reason TEXT,
    created_at TEXT NOT NULL);
  CREATE TABLE sale_items(
    id INTEGER PRIMARY KEY, sale_id INTEGER NOT NULL REFERENCES sales(id), tier_id INTEGER REFERENCES price_tiers(id),
    category_id INTEGER REFERENCES categories(id), label TEXT NOT NULL, unit_price INTEGER NOT NULL, unit_cost INTEGER NOT NULL,
    qty INTEGER NOT NULL CHECK(qty > 0), line_total INTEGER NOT NULL);

  -- shift_id = the drawer the cash refund came out of
  CREATE TABLE returns(
    id INTEGER PRIMARY KEY, return_no TEXT NOT NULL UNIQUE, original_sale_id INTEGER NOT NULL REFERENCES sales(id),
    user_id INTEGER NOT NULL REFERENCES users(id), approved_by INTEGER NOT NULL REFERENCES users(id), shift_id INTEGER REFERENCES shifts(id),
    refund_amount INTEGER NOT NULL, refund_method TEXT NOT NULL CHECK(refund_method IN ('cash','wallet','card')),
    reason TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
  CREATE TABLE return_items(
    id INTEGER PRIMARY KEY, return_id INTEGER NOT NULL REFERENCES returns(id), sale_item_id INTEGER NOT NULL REFERENCES sale_items(id),
    qty INTEGER NOT NULL CHECK(qty > 0), amount INTEGER NOT NULL);

  CREATE TABLE stock_adjustments(
    id INTEGER PRIMARY KEY, tier_id INTEGER NOT NULL REFERENCES price_tiers(id), qty_change INTEGER NOT NULL,
    reason TEXT NOT NULL CHECK(reason IN ('damaged','lost','count_correction','other')), notes TEXT NOT NULL DEFAULT '',
    user_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL);

  -- shift_id set = paid out of that shift's cash drawer; NULL = paid some other way (bank, owner's pocket)
  CREATE TABLE expenses(
    id INTEGER PRIMARY KEY, category TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount > 0), notes TEXT NOT NULL DEFAULT '',
    expense_date TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id), shift_id INTEGER REFERENCES shifts(id), created_at TEXT NOT NULL);

  CREATE TABLE audit_log(
    id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), action TEXT NOT NULL, details_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL);
  CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE INDEX idx_sales_created ON sales(created_at);
  CREATE INDEX idx_sales_shift ON sales(shift_id);
  CREATE INDEX idx_sales_held ON sales(status) WHERE status = 'held';
  CREATE INDEX idx_sale_items_sale ON sale_items(sale_id);
  CREATE INDEX idx_returns_created ON returns(created_at);
  CREATE INDEX idx_returns_sale ON returns(original_sale_id);
  CREATE INDEX idx_return_items_return ON return_items(return_id);
  CREATE INDEX idx_return_items_item ON return_items(sale_item_id);
  CREATE INDEX idx_expenses_date ON expenses(expense_date);
  CREATE INDEX idx_audit_created ON audit_log(created_at);
  `
]
export const SCHEMA_VERSION = MIGRATIONS.length

export function openDatabase(file: string): DB {
  const db = new Database(file)
  db.pragma('journal_mode = WAL')
  // FULL, not NORMAL: in WAL mode NORMAL may drop the last few commits after a power cut.
  db.pragma('synchronous = FULL')
  db.pragma('foreign_keys = ON')
  migrate(db)
  return db
}

export function currentVersion(db: DB): number {
  const has = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='schema_version'").get()
  if (!has) return 0
  return (db.prepare('SELECT COALESCE(MAX(version), 0) v FROM schema_version').get() as { v: number }).v
}

function migrate(db: DB): void {
  db.exec('CREATE TABLE IF NOT EXISTS schema_version(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)')
  const from = currentVersion(db)
  if (from > SCHEMA_VERSION) throw new Error(`Database version ${from} is newer than this app (${SCHEMA_VERSION})`)
  for (let v = from; v < SCHEMA_VERSION; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v])
      db.prepare('INSERT INTO schema_version VALUES (?, ?)').run(v + 1, karachiStamp())
    })()
  }
}
