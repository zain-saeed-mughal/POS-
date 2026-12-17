import { fmtDate, money } from '@shared/format'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Trend } from '@/components/Charts'
import { Button, Empty, Notice, Page, Panel, Stat } from '@/components/ui'
import { t, useData } from '@/lib/api'

export function DashboardPage() {
  const { data: d, reload } = useData('reports.dashboard')
  const { data: backup } = useData('backup.status')
  const go = useNavigate()
  useEffect(() => { const timer = setInterval(reload, 60_000); return () => clearInterval(timer) })
  return <Page title={t('nav.dashboard')} actions={<Button tone="brand" onClick={() => go('/sale')}>{t('nav.sale')}</Button>}>
    {backup?.lastError && <Notice tone="bad">{t('dash.backupBad')}</Notice>}
    {d && <><div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3"><Stat label={t('dash.sales')} value={money(d.sales)} /><Stat label={t('dash.bills')} value={String(d.bills)} /><Stat label={t('dash.profit')} value={money(d.profit)} tone={d.profit < 0 ? 'bad' : undefined} /><Stat label={t('dash.cash')} value={money(d.cash_in_drawer)} note={t('dash.openShifts', { n: d.open_shifts })} /><Stat label={t('dash.low')} value={String(d.low_stock)} tone={d.low_stock ? 'bad' : undefined} /></div>
      <div className="grid grid-cols-[2fr_1fr] gap-4"><Panel title={t('dash.week')}><Trend name={t('rep.net')} data={d.week.map((w) => ({ label: fmtDate(w.date).slice(0, 5), value: w.sales }))} /></Panel>
        <Panel title={t('dash.top')}>{d.top.length ? <table className="tbl"><thead><tr><th>{t('stk.tier')}</th><th className="n">{t('c.qty')}</th><th className="n">{t('rep.revenue')}</th></tr></thead><tbody>{d.top.map((x) => <tr key={x.id ?? 0}><td className="font-semibold">{x.label}</td><td className="n">{x.qty}</td><td className="n">{money(x.revenue)}</td></tr>)}</tbody></table> : <Empty text={t('dash.noSales')} />}</Panel></div></>}
  </Page>
}
