import { fmtDate, fmtDateTime, fmtHour, money } from '@shared/format'
import type { GroupRow, Range } from '@shared/types'
import { Printer } from 'lucide-react'
import { useState } from 'react'
import { Bars } from '@/components/Charts'
import { ExportButton } from '@/components/ExportButton'
import { RangePicker, rangeOf } from '@/components/Range'
import { StockTable } from '@/components/StockTable'
import { Button, Empty, Notice, Page, Panel, Stat, Tabs } from '@/components/ui'
import { attempt, call, t, tx, useData } from '@/lib/api'
import { toast, useApp } from '@/lib/store'
import { Difference } from './Shift'

type Tab = 'summary' | 'tiers' | 'categories' | 'profit' | 'cashiers' | 'hourly' | 'stock'
type Cells = (string | number)[][]
const period = (r: Range): string => `${fmtDate(r.from)} to ${fmtDate(r.to)}`
const Export = ({ title, range, rows }: { title: string; range?: Range; rows: Cells }) =>
  <ExportButton name={range ? `${title} ${range.from} to ${range.to}` : title} sheets={() => [{ name: title, rows: range ? [[title, period(range)], [], ...rows] : rows }]} />

export function ReportsPage() {
  const cats = useApp((s) => s.settings?.categories_enabled)
  const [tab, setTab] = useState<Tab>('summary')
  const [range, setRange] = useState(rangeOf('today'))
  const tabs = (['summary', 'tiers', 'categories', 'profit', 'cashiers', 'hourly', 'stock'] as Tab[]).filter((x) => x !== 'categories' || cats).map((id) => ({ id, label: t(`rep.${id}`) }))
  return <Page title={t('nav.reports')} actions={tab !== 'stock' && <RangePicker value={range} onChange={setRange} />}>
    <Tabs tabs={tabs} value={tab} onChange={setTab} />
    {tab === 'summary' && <Summary r={range} />}{tab === 'tiers' && <Groups r={range} kind="tiers" />}{tab === 'categories' && <Groups r={range} kind="categories" />}{tab === 'profit' && <Profit r={range} />}{tab === 'cashiers' && <Cashiers r={range} />}{tab === 'hourly' && <Hourly r={range} />}{tab === 'stock' && <Stock />}
  </Page>
}

function Summary({ r }: { r: Range }) {
  const { data: s } = useData('reports.summary', r)
  if (!s) return null
  const pay: [string, number, number][] = [[t('sale.cash'), s.cash, s.refund_cash], [t('sale.payWallet'), s.wallet, s.refund_wallet], [t('sale.card'), s.card, s.refund_card]]
  const rows: Cells = [['Bills', s.bills], ['Total sales', s.gross], ['Discounts', s.discount], ['Returns', s.returns], ['Net sales', s.net], ['Average bill', s.average], [], ['Payment method', 'Received', 'Refunded', 'Net'], ...pay.map(([k, a, b]) => [k, a, b, a - b])]
  return <><div className="flex justify-end gap-2"><Button onClick={() => void attempt(async () => { await call('print.zreport', r); toast(t('c.printed')) })}><Printer className="size-5" />{t('rep.printZ')}</Button><Export title="Sales summary" range={r} rows={rows} /></div>
    <div className="grid grid-cols-3 gap-3"><Stat label={t('rep.net')} value={money(s.net)} tone="good" /><Stat label={t('rep.bills')} value={String(s.bills)} /><Stat label={t('rep.average')} value={money(s.average)} /><Stat label={t('rep.gross')} value={money(s.gross)} /><Stat label={t('rep.discount')} value={money(s.discount)} /><Stat label={t('rep.returns')} value={money(s.returns)} /></div>
    <Panel title={t('rep.method')}><table className="tbl"><thead><tr><th>{t('rep.method')}</th><th className="n">{t('rep.receivedCol')}</th><th className="n">{t('rep.refundedCol')}</th><th className="n">{t('rep.net')}</th></tr></thead><tbody>{pay.map(([k, a, b]) => <tr key={k}><td className="font-semibold">{k}</td><td className="n">{money(a)}</td><td className="n">{money(b)}</td><td className="n font-semibold">{money(a - b)}</td></tr>)}</tbody></table></Panel></>
}

function Groups({ r, kind }: { r: Range; kind: 'tiers' | 'categories' }) {
  const { data } = useData(kind === 'tiers' ? 'reports.tiers' : 'reports.categories', r)
  if (!data) return null
  const sum = (f: (g: GroupRow) => number): number => data.reduce((n, g) => n + f(g), 0)
  const title = kind === 'tiers' ? 'Sales by price' : 'Sales by category'
  return <><div className="flex items-center justify-between gap-4"><p className="text-muted">{t('rep.beforeDiscount')}</p><Export title={title} range={r} rows={[['Name', 'Qty sold', 'Sales', 'Returned qty', 'Returned amount'], ...data.map((g) => [g.label, g.qty, g.revenue, g.returned_qty, g.returned]), ['Total', sum((g) => g.qty), sum((g) => g.revenue), sum((g) => g.returned_qty), sum((g) => g.returned)]]} /></div>
    {data.length ? <><Panel><Bars name={t('rep.revenue')} data={data.map((g) => ({ label: g.label, value: g.revenue }))} /></Panel><Panel><table className="tbl"><thead><tr><th>{t('c.name')}</th><th className="n">{t('ret.sold')}</th><th className="n">{t('rep.revenue')}</th><th className="n">{t('rep.returnedQty')}</th><th className="n">{t('rep.returns')}</th></tr></thead><tbody>{data.map((g) => <tr key={g.id ?? 0}><td className="font-semibold">{g.label}</td><td className="n">{g.qty}</td><td className="n">{money(g.revenue)}</td><td className="n">{g.returned_qty}</td><td className="n">{money(g.returned)}</td></tr>)}</tbody>
      <tfoot><tr className="text-lg font-bold"><td>{t('c.total')}</td><td className="n">{sum((g) => g.qty)}</td><td className="n">{money(sum((g) => g.revenue))}</td><td className="n">{sum((g) => g.returned_qty)}</td><td className="n">{money(sum((g) => g.returned))}</td></tr></tfoot></table></Panel></> : <Panel><Empty /></Panel>}</>
}

function Profit({ r }: { r: Range }) {
  const { data: p } = useData('reports.profit', r)
  if (!p) return null
  const line = (k: string, n: number, cls = '') => <div className={`flex justify-between border-b border-line py-2 ${cls}`}><dt>{k}</dt><dd>{money(n)}</dd></div>
  return <><div className="flex justify-end"><Export title="Profit" range={r} rows={[['Net sales', p.net_sales], ['Cost of goods sold', -p.cogs], ['Gross profit', p.gross_profit], ...p.expense_by_category.map((e) => [`Expense: ${e.category}`, -e.amount]), ['Net profit', p.net_profit], [], ['Sales without a cost price', p.uncosted_sales]]} /></div>
    {p.uncosted_sales > 0 && <Notice>{t('rep.uncosted', { amount: money(p.uncosted_sales) })}</Notice>}
    <Panel className="max-w-2xl"><dl className="text-lg">{line(t('rep.net'), p.net_sales)}{line(`− ${t('rep.cogs')}`, -p.cogs)}{line(t('rep.grossProfit'), p.gross_profit, 'font-bold')}{p.expense_by_category.map((e) => <div key={e.category}>{line(`− ${tx(`exp.${e.category}`, e.category)}`, -e.amount)}</div>)}{line(t('rep.netProfit'), p.net_profit, `border-0 text-3xl font-extrabold ${p.net_profit < 0 ? 'text-bad' : 'text-good'}`)}</dl></Panel></>
}

function Cashiers({ r }: { r: Range }) {
  const { data } = useData('reports.cashiers', r)
  if (!data) return null
  const closed = data.shifts.filter((s) => s.closed_at)
  return <><div className="flex justify-end"><Export title="Cashiers" range={r} rows={[['Cashier', 'Bills', 'Sales', 'Discounts', 'Returns'], ...data.cashiers.map((c) => [c.name, c.bills, c.sales, c.discount, c.returns]), [], ['Shift opened', 'Shift closed', 'Cashier', 'Expected', 'Counted', 'Difference'], ...closed.map((s) => [fmtDateTime(s.opened_at), fmtDateTime(s.closed_at ?? ''), s.user_name, s.expected_cash, s.closing_cash_counted ?? 0, s.difference ?? 0])]} /></div>
    <Panel>{data.cashiers.length ? <table className="tbl"><thead><tr><th>{t('hist.cashier')}</th><th className="n">{t('rep.bills')}</th><th className="n">{t('rep.revenue')}</th><th className="n">{t('rep.discount')}</th><th className="n">{t('rep.returns')}</th></tr></thead><tbody>{data.cashiers.map((c) => <tr key={c.user_id}><td className="text-lg font-semibold">{c.name}</td><td className="n">{c.bills}</td><td className="n font-semibold">{money(c.sales)}</td><td className="n">{money(c.discount)}</td><td className="n">{money(c.returns)}</td></tr>)}</tbody></table> : <Empty />}</Panel>
    <Panel title={t('rep.shiftHistory')}>{closed.length ? <table className="tbl"><thead><tr><th>{t('shift.opened')}</th><th>{t('shift.closedAt')}</th><th>{t('hist.cashier')}</th><th className="n">{t('shift.expected')}</th><th className="n">{t('shift.counted')}</th><th>{t('shift.difference')}</th></tr></thead><tbody>{closed.map((s) => <tr key={s.id}><td>{fmtDateTime(s.opened_at)}</td><td>{fmtDateTime(s.closed_at ?? '')}</td><td className="font-semibold">{s.user_name}</td><td className="n">{money(s.expected_cash)}</td><td className="n">{money(s.closing_cash_counted ?? 0)}</td><td><Difference n={s.difference ?? 0} /></td></tr>)}</tbody></table> : <Empty />}</Panel></>
}

function Hourly({ r }: { r: Range }) {
  const { data } = useData('reports.hourly', r)
  if (!data) return null
  return <><div className="flex justify-end"><Export title="Busy hours" range={r} rows={[['Hour', 'Bills', 'Sales'], ...data.map((h) => [fmtHour(h.hour), h.bills, h.sales])]} /></div>
    <Panel><Bars name={t('rep.revenue')} data={data.map((h) => ({ label: fmtHour(h.hour), value: h.sales }))} /></Panel>
    <Panel><table className="tbl"><thead><tr><th>{t('rep.hour')}</th><th className="n">{t('rep.bills')}</th><th className="n">{t('rep.revenue')}</th></tr></thead><tbody>{data.map((h) => <tr key={h.hour}><td>{fmtHour(h.hour)}</td><td className="n">{h.bills}</td><td className="n">{money(h.sales)}</td></tr>)}</tbody></table></Panel></>
}

function Stock() {
  const { data } = useData('tiers.list', { all: true })
  if (!data) return null
  const low = data.filter((x) => x.is_active && x.stock_qty <= x.low_stock_alert)
  return <><div className="flex justify-end"><Export title="Stock" rows={[['Price tier', 'In stock', 'Cost each', 'Value at cost', 'Value at sale price', 'Low stock'], ...data.map((x) => [x.label, x.stock_qty, x.cost_price, x.stock_qty * x.cost_price, x.stock_qty * x.price, x.is_active && x.stock_qty <= x.low_stock_alert ? 'LOW' : ''])]} /></div>
    {low.length > 0 && <Notice tone="bad"><b>{t('dash.low')}:</b> {low.map((x) => `${x.label} (${x.stock_qty})`).join(', ')}</Notice>}<Panel><StockTable tiers={data} /></Panel></>
}
