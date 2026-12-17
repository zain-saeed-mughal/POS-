import { fmtDateTime, money } from '@shared/format'
import type { SaleHead, SalesQuery } from '@shared/types'
import { useEffect, useState } from 'react'
import { ExportButton } from '@/components/ExportButton'
import { RangePicker, rangeOf } from '@/components/Range'
import { paidBy, SaleStatus, SaleView } from '@/components/SaleView'
import { Button, Empty, Page, Panel, TextInput } from '@/components/ui'
import { attempt, call, t } from '@/lib/api'
import { toast, useApp } from '@/lib/store'

export function HistoryPage() {
  const owner = useApp((s) => s.user?.role === 'owner')
  const [q, setQ] = useState<Omit<SalesQuery, 'offset'>>({ ...rangeOf('today'), search: '', status: 'all' })
  const [rows, setRows] = useState<SaleHead[]>([])
  const [total, setTotal] = useState(0)
  const [view, setView] = useState<number | null>(null)
  const load = (offset: number): Promise<unknown> => attempt(async () => {
    const p = await call('sales.list', { ...q, offset })
    setRows((old) => (offset ? [...old, ...p.rows] : p.rows)); setTotal(p.total)
  })
  useEffect(() => { void load(0) }, [q]) // eslint-disable-line react-hooks/exhaustive-deps
  const exportAll = async () => {
    const all: SaleHead[] = []
    for (let n = 1; all.length < n;) { const p = await call('sales.list', { ...q, offset: all.length }); all.push(...p.rows); n = p.rows.length ? p.total : 0 }
    return [{ name: 'Sales', rows: [['Invoice', 'Date and time', 'Cashier', 'Subtotal', 'Discount', 'Total', 'Cash', 'Wallet', 'Card', 'Refunded', 'Status'], ...all.map((s) => [s.invoice_no ?? '', fmtDateTime(s.created_at), s.user_name, s.subtotal, s.discount, s.total, s.paid_cash - s.change_given, s.paid_wallet, s.paid_card, s.refunded, s.status])] }]
  }
  return <Page title={t(owner ? 'nav.history' : 'nav.myReceipts')} actions={<><RangePicker value={q} onChange={(r) => setQ({ ...q, ...r })} />{owner ? <ExportButton name={`Sales ${q.from} to ${q.to}`} sheets={exportAll} />
    : <Button onClick={() => void attempt(async () => { await call('print.last'); toast(t('c.printed')) })}>{t('c.reprint')}</Button>}</>}>
    <Panel><div className="mb-3 flex flex-wrap items-center gap-3"><TextInput aria-label={t('hist.search')} placeholder={t('hist.search')} className="max-w-sm" value={q.search} onChange={(search) => setQ({ ...q, search })} />
      <select aria-label={t('c.status')} className="field w-auto!" value={q.status} onChange={(e) => setQ({ ...q, status: e.target.value as SalesQuery['status'] })}><option value="all">{t('c.all')}</option><option value="completed">{t('hist.completed')}</option><option value="void">{t('hist.void')}</option></select><span className="text-muted">{t('hist.count', { n: total })}</span></div>
      {rows.length ? <table className="tbl"><thead><tr><th>{t('hist.invoice')}</th><th>{t('c.time')}</th><th>{t('hist.cashier')}</th><th>{t('hist.paid')}</th><th className="n">{t('c.total')}</th><th>{t('c.status')}</th><th /></tr></thead><tbody>{rows.map((s) => <tr key={s.id}><td className="font-semibold">{s.invoice_no}</td><td>{fmtDateTime(s.created_at)}</td><td>{s.user_name}</td><td>{paidBy(s)}</td><td className="n font-semibold">{money(s.total)}</td><td><SaleStatus s={s} /></td><td className="n"><Button onClick={() => setView(s.id)}>{t('c.view')}</Button></td></tr>)}</tbody></table> : <Empty />}
      {rows.length < total && <div className="mt-3 text-center"><Button onClick={() => void load(rows.length)}>{t('c.more')}</Button></div>}</Panel>
    {view !== null && <SaleView id={view} onClose={() => setView(null)} onChanged={() => void load(0)} />}
  </Page>
}
