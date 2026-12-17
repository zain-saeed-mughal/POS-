/** HTML for thermal slips. Plain black text, sized for the printable area of 58mm and 80mm paper. */
import { fmtDate, fmtDateTime, money } from '@shared/format'
import type { Range, Settings } from '@shared/types'
import type { DB } from './db'
import { fail } from './errors'
import { byTier, profit, summary } from './services/reports'
import { getSale } from './services/sales'
import { getSettings, logoDataUrl } from './services/settings'
import { shiftSummary } from './services/shifts'

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const num = (n: number): string => n.toLocaleString('en-US')
const row = (l: string, r: string, cls = ''): string => `<div class="row ${cls}"><span>${esc(l)}</span><span>${esc(r)}</span></div>`
const HR = '<hr>'

export const PRINTABLE_MM = { 58: 48, 80: 72 } as const

function page(s: Settings, body: string): string {
  const small = s.receipt_width_mm === 58
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { margin: 0 }
    * { box-sizing: border-box }
    body { margin: 0 auto; padding: 2mm 0 6mm; width: ${PRINTABLE_MM[s.receipt_width_mm]}mm; color: #000; background: #fff;
      font: ${small ? 11 : 13}px/1.35 'Segoe UI', Arial, sans-serif; font-variant-numeric: tabular-nums; overflow-wrap: anywhere }
    h1 { font-size: ${small ? 16 : 20}px; margin: 0; line-height: 1.2 } .c { text-align: center }
    .row { display: flex; justify-content: space-between; gap: 2mm } .row span:last-child { white-space: nowrap; text-align: right }
    .b { font-weight: 700 } .big { font-size: ${small ? 16 : 20}px; font-weight: 700 }
    .copy { border: 1px solid #000; text-align: center; font-weight: 700; margin: 1mm 0 }
    hr { border: 0; border-top: 1px dashed #000; margin: 1.5mm 0 } img { max-width: 60%; max-height: 22mm; display: block; margin: 0 auto 1mm }
  </style></head><body>${body}</body></html>`
}

function head(db: DB, s: Settings): string {
  const logo = logoDataUrl(db)
  return `<div class="c">${logo ? `<img src="${logo}">` : ''}<h1>${esc(s.shop_name)}</h1>
    ${s.shop_address ? `<div>${esc(s.shop_address)}</div>` : ''}${s.shop_phone ? `<div>${esc(s.shop_phone)}</div>` : ''}</div>${HR}`
}

export function saleReceipt(db: DB, saleId: number, copy: boolean): string {
  const s = getSettings(db)
  const x = getSale(db, saleId)
  if (!x.invoice_no) fail('err.nothingToPrint')
  const paid = [x.paid_cash && row('Cash received', num(x.paid_cash)), x.paid_wallet && row('JazzCash/Easypaisa', num(x.paid_wallet)), x.paid_card && row('Card', num(x.paid_card))]
  return page(s, `${head(db, s)}
    ${x.status === 'void' ? '<div class="copy">VOID</div>' : copy ? '<div class="copy">REPRINT</div>' : ''}
    ${row('Invoice', x.invoice_no ?? '')}${row('Date', fmtDateTime(x.created_at))}${row('Cashier', x.user_name)}${HR}
    ${x.items.map((i) => row(`${i.label}${i.tier_id === null ? ` (${num(i.unit_price)})` : ''} × ${i.qty}`, num(i.line_total))).join('')}${HR}
    ${x.discount ? row('Subtotal', num(x.subtotal)) + row('Discount', `-${num(x.discount)}`) : ''}
    ${row('TOTAL', money(x.total), 'big')}${HR}
    ${paid.filter(Boolean).join('')}${x.paid_cash ? row('Change', num(x.change_given), 'b') : ''}${HR}
    <div class="c">${esc(s.receipt_footer)}<div class="b">Thank you!</div></div>`)
}

export function returnSlip(db: DB, returnId: number): string {
  const s = getSettings(db)
  const r = db.prepare(`SELECT r.*, s.invoice_no, u.name user_name, a.name approver FROM returns r JOIN sales s ON s.id = r.original_sale_id
    JOIN users u ON u.id = r.user_id JOIN users a ON a.id = r.approved_by WHERE r.id = ?`).get(returnId) as
    { return_no: string; invoice_no: string; user_name: string; approver: string; refund_amount: number; refund_method: string; reason: string; created_at: string } | undefined
  if (!r) return fail('err.notFound')
  const items = db.prepare('SELECT i.label, ri.qty, ri.amount FROM return_items ri JOIN sale_items i ON i.id = ri.sale_item_id WHERE ri.return_id = ?').all(returnId) as { label: string; qty: number; amount: number }[]
  const how = { cash: 'Cash', wallet: 'JazzCash/Easypaisa', card: 'Card' }[r.refund_method] ?? r.refund_method
  return page(s, `${head(db, s)}<div class="copy">RETURN</div>
    ${row('Return no', r.return_no)}${row('Invoice', r.invoice_no)}${row('Date', fmtDateTime(r.created_at))}${row('Cashier', r.user_name)}${row('Approved by', r.approver)}${HR}
    ${items.map((i) => row(`${i.label} × ${i.qty}`, num(i.amount))).join('')}${HR}
    ${row('REFUND', money(r.refund_amount), 'big')}${row('Refunded by', how)}<div>Reason: ${esc(r.reason)}</div>${HR}
    <br><div>Customer signature: ______________</div>`)
}

export function shiftSlip(db: DB, shiftId: number): string {
  const s = getSettings(db)
  const x = shiftSummary(db, shiftId)
  const d = x.difference ?? 0
  return page(s, `${head(db, s)}<div class="c b">SHIFT SUMMARY</div>
    ${row('Cashier', x.user_name)}${row('Opened', fmtDateTime(x.opened_at))}${x.closed_at ? row('Closed', fmtDateTime(x.closed_at)) : ''}${HR}
    ${row('Bills', num(x.bills))}${row('Total sales', num(x.total_sales), 'b')}${row('  Wallet', num(x.wallet_sales))}${row('  Card', num(x.card_sales))}${row('  Cash', num(x.cash_sales))}${row('Discounts given', num(x.discount))}${HR}
    ${row('Opening cash', num(x.opening_cash))}${row('+ Cash sales', num(x.cash_sales))}${row('- Cash refunds', num(x.cash_refunds))}${row('- Cash expenses', num(x.cash_expenses))}
    ${row('Expected cash', num(x.expected_cash), 'b')}${x.closed_at ? row('Counted cash', num(x.closing_cash_counted ?? 0), 'b') + row(d < 0 ? 'SHORT' : d > 0 ? 'EXCESS' : 'DIFFERENCE', num(Math.abs(d)), 'big') : ''}
    ${x.notes ? `<div>Notes: ${esc(x.notes)}</div>` : ''}${HR}<br><div>Signature: ______________</div>`)
}

export function zReport(db: DB, r: Range, now: string): string {
  const s = getSettings(db)
  const x = summary(db, r)
  const p = profit(db, r)
  return page(s, `${head(db, s)}<div class="c b">Z-REPORT</div>
    ${row('Period', r.from === r.to ? fmtDate(r.from) : `${fmtDate(r.from)} - ${fmtDate(r.to)}`)}${row('Printed', fmtDateTime(now))}${HR}
    ${row('Bills', num(x.bills))}${row('Average bill', num(x.average))}${row('Total sales', num(x.gross))}${row('Discounts', `-${num(x.discount)}`)}${row('Returns', `-${num(x.returns)}`)}${row('NET SALES', money(x.net), 'big')}${HR}
    ${row('Cash', num(x.cash - x.refund_cash))}${row('JazzCash/Easypaisa', num(x.wallet - x.refund_wallet))}${row('Card', num(x.card - x.refund_card))}${HR}
    ${byTier(db, r).map((t) => row(`${t.label} × ${t.qty}`, num(t.revenue))).join('')}${HR}${row('Expenses', num(p.expenses))}`)
}

export function testSlip(db: DB, now: string): string {
  const s = getSettings(db)
  return page(s, `${head(db, s)}<div class="c b">TEST PRINT</div>${row('Paper', `${s.receipt_width_mm} mm`)}${row('Time', fmtDateTime(now))}${HR}
    ${row('Rs 199 × 3', '597')}${row('TOTAL', 'Rs 597', 'big')}${HR}<div class="c">If both edges are visible, the width is right.</div>`)
}
