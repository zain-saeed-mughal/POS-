import { money } from '@shared/format'
import type { Tier } from '@shared/types'
import { t } from '@/lib/api'
import { Badge } from './ui'

export function StockTable({ tiers }: { tiers: Tier[] }) {
  const sum = (f: (x: Tier) => number): number => tiers.reduce((n, x) => n + f(x), 0)
  return <table className="tbl"><thead><tr><th>{t('stk.tier')}</th><th className="n">{t('stk.inStock')}</th><th className="n">{t('stk.cost')}</th><th className="n">{t('stk.atCost')}</th><th className="n">{t('stk.atSale')}</th><th>{t('c.status')}</th></tr></thead>
    <tbody>{tiers.map((x) => <tr key={x.id}><td className="text-lg font-semibold"><span className="mr-2 inline-block size-4 rounded-sm align-[-2px]" style={{ background: x.color }} />{x.label}</td><td className="n text-lg">{x.stock_qty.toLocaleString('en-US')}</td><td className="n">{money(x.cost_price)}</td><td className="n">{money(x.stock_qty * x.cost_price)}</td><td className="n">{money(x.stock_qty * x.price)}</td><td>{!x.is_active ? <Badge tone="plain">{t('c.inactive')}</Badge> : x.stock_qty <= x.low_stock_alert ? <Badge tone="bad">{t('stk.low')}</Badge> : <Badge tone="good">{t('stk.ok')}</Badge>}</td></tr>)}</tbody>
    <tfoot><tr className="text-lg font-bold"><td>{t('c.total')}</td><td className="n">{sum((x) => x.stock_qty).toLocaleString('en-US')}</td><td /><td className="n">{money(sum((x) => x.stock_qty * x.cost_price))}</td><td className="n">{money(sum((x) => x.stock_qty * x.price))}</td><td /></tr></tfoot></table>
}
