import type { StringKey } from '@shared/i18n'
import { fmtDate, fmtDateTime, karachiToday, money } from '@shared/format'
import type { AdjustReason, Tier } from '@shared/types'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { rangeOf } from '@/components/Range'
import { StockTable } from '@/components/StockTable'
import { ask, Badge, Button, Empty, Field, Modal, NumInput, Page, Panel, Tabs, TextInput } from '@/components/ui'
import { attempt, call, t, useData } from '@/lib/api'
import { toast } from '@/lib/store'

type Tab = 'overview' | 'purchase' | 'adjust' | 'count'

export function StockPage() {
  const [tab, setTab] = useState<Tab>('overview')
  const { data: tiers, reload } = useData('tiers.list', { all: true })
  return <Page title={t('nav.stock')}>
    <Tabs value={tab} onChange={setTab} tabs={[{ id: 'overview', label: t('stk.overview') }, { id: 'purchase', label: t('stk.purchase') }, { id: 'adjust', label: t('stk.adjust') }, { id: 'count', label: t('stk.count') }]} />
    {tiers && tab === 'overview' && <Panel><StockTable tiers={tiers} /></Panel>}
    {tiers && tab === 'purchase' && <PurchaseTab tiers={tiers} onSaved={reload} />}
    {tiers && tab === 'adjust' && <AdjustTab tiers={tiers} onSaved={reload} />}
    {tiers && tab === 'count' && <CountTab tiers={tiers} onSaved={reload} />}
  </Page>
}
const TierSelect = ({ tiers, value, onChange }: { tiers: Tier[]; value: number; onChange: (id: number) => void }) =>
  <select aria-label={t('stk.tier')} className="field" value={value} onChange={(e) => onChange(Number(e.target.value))}>{tiers.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>

interface Row { tierId: number; qty: number | null; cost: number | null }
function PurchaseTab({ tiers, onSaved }: { tiers: Tier[]; onSaved: () => void }) {
  const blank = (x: Tier = tiers[0]): Row => ({ tierId: x.id, qty: null, cost: x.cost_price || null })
  const [date, setDate] = useState(karachiToday())
  const [supplier, setSupplier] = useState<number | null>(null)
  const [notes, setNotes] = useState('')
  const [rows, setRows] = useState<Row[]>(() => [blank()])
  const [adding, setAdding] = useState(false)
  const suppliers = useData('suppliers.list')
  const recent = useData('stock.purchases', rangeOf('month'))
  const filled = rows.filter((r): r is { tierId: number; qty: number; cost: number } => !!r.qty && r.cost !== null)
  const set = (i: number, p: Partial<Row>): void => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)))
  const addRow = (): void => setRows([...rows, blank(tiers.find((x) => !rows.some((r) => r.tierId === x.id)))])
  const save = (): void => void attempt(async () => {
    await call('stock.purchase', { supplierId: supplier, purchaseDate: date, notes, items: filled })
    toast(t('c.saved')); setRows([blank()]); setNotes(''); onSaved(); recent.reload()
  })
  return <><Panel><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save() }}>
    <div className="grid grid-cols-[auto_1fr_1fr] gap-4"><Field label={t('c.date')}><input type="date" required className="field" max={karachiToday()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <div><span className="mb-1 block font-semibold">{t('stk.supplier')}</span><div className="flex gap-2"><select aria-label={t('stk.supplier')} className="field" value={supplier ?? ''} onChange={(e) => setSupplier(Number(e.target.value) || null)}><option value="">{t('stk.noSupplier')}</option>{suppliers.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select><Button className="min-h-12" aria-label={t('stk.newSupplier')} title={t('stk.newSupplier')} onClick={() => setAdding(true)}><Plus /></Button></div></div>
      <Field label={t('c.notes')}><TextInput maxLength={300} value={notes} onChange={setNotes} /></Field></div>
    <table className="tbl"><thead><tr><th>{t('stk.tier')}</th><th className="n">{t('c.qty')}</th><th className="n">{t('stk.cost')}</th><th className="n">{t('c.total')}</th><th /></tr></thead><tbody>{rows.map((r, i) => <tr key={i}>
      <td><TierSelect tiers={tiers} value={r.tierId} onChange={(tierId) => set(i, { tierId, cost: tiers.find((x) => x.id === tierId)?.cost_price || null })} /></td><td><NumInput aria-label={t('c.qty')} value={r.qty} onChange={(qty) => set(i, { qty })} /></td><td><NumInput aria-label={t('stk.cost')} value={r.cost} onChange={(cost) => set(i, { cost })} /></td><td className="n text-lg font-semibold">{money((r.qty ?? 0) * (r.cost ?? 0))}</td><td><Button tone="quiet" aria-label={t('c.delete')} disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 className="size-5" /></Button></td></tr>)}</tbody></table>
    <div className="flex items-center justify-between"><Button onClick={addRow}><Plus className="size-5" />{t('stk.addRow')}</Button><div className="flex items-center gap-4"><b className="text-2xl">{money(filled.reduce((s, r) => s + r.qty * r.cost, 0))}</b><Button type="submit" tone="brand" big disabled={!filled.length || filled.length !== rows.length}>{t('stk.savePurchase')}</Button></div></div></form></Panel>
    <Panel title={t('stk.recentPurchases')}>{recent.data?.length ? <table className="tbl"><thead><tr><th>{t('c.date')}</th><th>{t('stk.supplier')}</th><th>{t('stk.details')}</th><th className="n">{t('c.qty')}</th><th className="n">{t('c.total')}</th></tr></thead><tbody>{recent.data.map((p) => <tr key={p.id}><td className="whitespace-nowrap">{fmtDate(p.purchase_date)}</td><td>{p.supplier_name ?? '—'}</td><td>{p.detail}{p.notes && <span className="block text-muted">{p.notes}</span>}</td><td className="n">{p.pieces.toLocaleString('en-US')}</td><td className="n font-semibold">{money(p.total_amount)}</td></tr>)}</tbody></table> : <Empty />}</Panel>
    {adding && <SupplierForm onClose={() => setAdding(false)} onSaved={(id) => { setAdding(false); suppliers.reload(); setSupplier(id) }} />}</>
}

function SupplierForm({ onClose, onSaved }: { onClose: () => void; onSaved: (id: number) => void }) {
  const [s, setS] = useState({ name: '', phone: '', notes: '' })
  return <Modal title={t('stk.newSupplier')} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void attempt(async () => onSaved((await call('suppliers.save', s)).id)) }}><Field label={t('c.name')}><TextInput maxLength={60} value={s.name} onChange={(name) => setS({ ...s, name })} /></Field><Field label={t('c.phone')}><TextInput maxLength={40} value={s.phone} onChange={(phone) => setS({ ...s, phone })} /></Field><Field label={t('c.notes')}><TextInput maxLength={300} value={s.notes} onChange={(notes) => setS({ ...s, notes })} /></Field><Button type="submit" tone="brand" big className="w-full" disabled={!s.name.trim()}>{t('c.save')}</Button></form></Modal>
}

const REASONS: AdjustReason[] = ['damaged', 'lost', 'count_correction', 'other']
const reasonText = (r: AdjustReason): string => t(`stk.${r}` as StringKey)
function AdjustTab({ tiers, onSaved }: { tiers: Tier[]; onSaved: () => void }) {
  const [tierId, setTierId] = useState(tiers[0].id)
  const [qty, setQty] = useState<number | null>(null)
  const [reason, setReason] = useState<AdjustReason>('damaged')
  const [notes, setNotes] = useState('')
  const recent = useData('stock.adjustments', rangeOf('month'))
  const now = tiers.find((x) => x.id === tierId)?.stock_qty ?? 0
  return <><Panel><form className="grid grid-cols-[1fr_1fr_1fr_1.4fr_auto] items-start gap-4" onSubmit={(e) => { e.preventDefault(); void attempt(async () => {
    await call('stock.adjust', { tierId, qty: qty ?? 0, reason, notes }); toast(t('c.saved')); setQty(null); setNotes(''); onSaved(); recent.reload()
  }) }}><Field label={t('stk.tier')} help={`${t('stk.inStock')}: ${now}`}><TierSelect tiers={tiers} value={tierId} onChange={setTierId} /></Field><Field label={t('stk.change')} help={qty ? t('stk.after', { n: now + qty }) : undefined}><NumInput signed placeholder="-5" value={qty} onChange={setQty} /></Field>
    <Field label={t('c.reason')}><select className="field" value={reason} onChange={(e) => setReason(e.target.value as AdjustReason)}>{REASONS.map((r) => <option key={r} value={r}>{reasonText(r)}</option>)}</select></Field><Field label={t('c.notes')}><TextInput maxLength={200} value={notes} onChange={setNotes} /></Field><Button type="submit" tone="brand" className="mt-7 min-h-12" disabled={!qty}>{t('stk.saveAdjust')}</Button></form></Panel>
    <Panel title={t('stk.recentAdjust')}>{recent.data?.length ? <table className="tbl"><thead><tr><th>{t('c.time')}</th><th>{t('stk.tier')}</th><th className="n">{t('c.qty')}</th><th>{t('c.reason')}</th><th>{t('c.notes')}</th><th>{t('c.user')}</th></tr></thead><tbody>{recent.data.map((a) => <tr key={a.id}><td>{fmtDateTime(a.created_at)}</td><td className="font-semibold">{a.tier_label}</td><td className={`n font-bold ${a.qty_change < 0 ? 'text-bad' : 'text-good'}`}>{a.qty_change > 0 ? '+' : ''}{a.qty_change}</td><td>{reasonText(a.reason)}</td><td>{a.notes}</td><td>{a.user_name}</td></tr>)}</tbody></table> : <Empty />}</Panel></>
}

function CountTab({ tiers, onSaved }: { tiers: Tier[]; onSaved: () => void }) {
  const [counts, setCounts] = useState<Record<number, number | null>>({})
  const [notes, setNotes] = useState('')
  const lines = tiers.flatMap((x) => { const c = counts[x.id]; return c === null || c === undefined ? [] : [{ tierId: x.id, systemQty: x.stock_qty, counted: c }] })
  const wrong = lines.filter((l) => l.counted !== l.systemQty)
  const apply = async (): Promise<void> => {
    if (!(await ask(t('stk.applyAsk', { n: wrong.length }), t('stk.apply'), false))) return
    await attempt(async () => { const r = await call('stock.applyCount', { lines, notes }); toast(t('stk.applied', { n: r.corrected })); setCounts({}); setNotes('') })
    onSaved()
  }
  return <Panel><p className="mb-3 text-muted">{t('stk.countHelp')}</p><table className="tbl"><thead><tr><th>{t('stk.tier')}</th><th className="n">{t('stk.system')}</th><th className="n">{t('stk.counted')}</th><th>{t('shift.difference')}</th></tr></thead><tbody>{tiers.map((x) => {
    const c = counts[x.id] ?? null
    const d = c === null ? null : c - x.stock_qty
    return <tr key={x.id}><td className="text-lg font-semibold">{x.label}</td><td className="n text-lg">{x.stock_qty}</td><td className="w-44"><NumInput aria-label={`${t('stk.counted')} ${x.label}`} value={c} onChange={(n) => setCounts({ ...counts, [x.id]: n })} /></td><td className="w-48">{d !== null && <Badge tone={d === 0 ? 'good' : d < 0 ? 'bad' : 'warn'}>{d === 0 ? t('shift.exact') : d > 0 ? `+${d}` : d}</Badge>}</td></tr>
  })}</tbody></table><div className="mt-4 flex items-end gap-4"><Field label={t('c.notes')} className="flex-1"><TextInput maxLength={200} value={notes} onChange={setNotes} /></Field><Button tone="brand" big disabled={!wrong.length} onClick={() => void apply()}>{t('stk.apply')}</Button></div></Panel>
}
