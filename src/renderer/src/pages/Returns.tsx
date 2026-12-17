import { fmtDateTime, fmtTime, money } from '@shared/format'
import type { PayMethod, ReturnLookup } from '@shared/types'
import { Minus, Plus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Badge, Button, Empty, Field, Notice, Page, Panel, TextInput, Toggle, withOwnerPin } from '@/components/ui'
import { attempt, call, t, useData } from '@/lib/api'
import { toast } from '@/lib/store'

export function ReturnsPage() {
  const [no, setNo] = useState('')
  const [sale, setSale] = useState<ReturnLookup | null>(null)
  const { data: today, reload } = useData('returns.today')
  const find = (invoiceNo: string): void => void attempt(async () => setSale(await call('returns.lookup', { invoiceNo })))
  if (sale) return <ReturnForm sale={sale} onBack={() => { setSale(null); setNo(''); reload() }} />
  return <Page title={t('nav.returns')}>
    <Panel title={t('ret.find')}><form className="flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); if (no.trim()) find(no) }}><TextInput autoFocus aria-label={t('hist.search')} placeholder="DS-261217-0001" value={no} onChange={setNo} /><Button type="submit" tone="brand" className="min-h-12"><Search className="size-5" />{t('ret.findBtn')}</Button></form></Panel>
    <Panel title={t('ret.today')}>{today?.length ? <table className="tbl"><tbody>{today.map((s) => <tr key={s.id}><td className="font-semibold">{s.invoice_no}</td><td>{fmtTime(s.created_at)}</td><td>{s.user_name}</td><td className="n font-semibold">{money(s.total)}</td><td className="n"><Button onClick={() => find(s.invoice_no ?? '')}>{t('c.view')}</Button></td></tr>)}</tbody></table> : <Empty />}</Panel>
  </Page>
}

function ReturnForm({ sale, onBack }: { sale: ReturnLookup; onBack: () => void }) {
  const [qty, setQty] = useState<Record<number, number>>({})
  const [reason, setReason] = useState('')
  const [method, setMethod] = useState<PayMethod>('cash')
  const [late, setLate] = useState(false)
  const [quote, setQuote] = useState<{ total: number; lines: { saleItemId: number; amount: number }[] }>({ total: 0, lines: [] })
  const items = Object.entries(qty).filter(([, n]) => n > 0).map(([id, n]) => ({ saleItemId: Number(id), qty: n }))
  const key = JSON.stringify(items)
  useEffect(() => {
    if (!items.length) return setQuote({ total: 0, lines: [] })
    let live = true
    void attempt(() => call('returns.quote', { saleId: sale.id, items })).then((q) => { if (live && q) setQuote(q) })
    return () => { live = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (): void => void withOwnerPin(async (ownerPin) => {
    const r = await call('returns.create', { saleId: sale.id, items, reason, refundMethod: method, ownerPin, overrideDays: late })
    toast(t('ret.done', { no: r.returnNo }))
    void call('print.return', { returnId: r.id }).catch(() => toast(t('c.printFailed'), 'bad', { label: t('c.reprint'), run: () => void attempt(() => call('print.return', { returnId: r.id })) }))
  }).then((ok) => { if (ok) onBack() })
  const ready = items.length > 0 && reason.trim() && (!sale.tooOld || late)
  const step = 'grid size-11 place-items-center rounded-md border border-[#8496a3] hover:bg-soft disabled:opacity-40'
  return <Page title={sale.invoice_no ?? ''} actions={<Button onClick={onBack}>{t('c.back')}</Button>}>
    <p className="text-muted">{fmtDateTime(sale.created_at)}, {sale.user_name}. {t('c.total')}: {money(sale.total)}</p>
    {sale.tooOld && <Notice><p>{t('ret.tooOld', { days: sale.ageDays, limit: sale.daysLimit })}</p><Toggle on={late} onChange={setLate} label={t('ret.override')} /></Notice>}
    <Panel title={t('ret.pick')}><table className="tbl"><thead><tr><th>{t('stk.details')}</th><th className="n">{t('ret.sold')}</th><th className="n">{t('ret.already')}</th><th>{t('ret.returning')}</th><th className="n">{t('ret.refund')}</th></tr></thead><tbody>{sale.items.map((i) => {
      const left = i.qty - i.returned_qty
      const n = qty[i.id] ?? 0
      const set = (x: number): void => setQty({ ...qty, [i.id]: Math.max(0, Math.min(left, x)) })
      return <tr key={i.id}><td className="text-lg font-semibold">{i.label}{i.tier_id === null && ` (${i.unit_price})`} {i.category_name && <span className="font-normal text-muted">{i.category_name}</span>}</td><td className="n">{i.qty}</td><td className="n">{i.returned_qty}</td>
        <td>{left ? <span className="flex items-center gap-2"><button aria-label={t('sale.less')} className={step} disabled={!n} onClick={() => set(n - 1)}><Minus /></button><b className="w-10 text-center text-xl">{n}</b><button aria-label={t('sale.more')} className={step} disabled={n >= left} onClick={() => set(n + 1)}><Plus /></button><Button onClick={() => set(left)}>{t('c.all')}</Button></span> : <Badge tone="plain">{t('ret.already')}</Badge>}</td>
        <td className="n font-semibold">{money(quote.lines.find((l) => l.saleItemId === i.id)?.amount ?? 0)}</td></tr>
    })}</tbody></table></Panel>
    <Panel><div className="grid grid-cols-[1fr_auto_auto] items-end gap-4"><Field label={t('c.reason')}><TextInput maxLength={200} placeholder={t('ret.reasonHint')} value={reason} onChange={setReason} /></Field>
      <Field label={t('ret.method')}><select className="field" value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}><option value="cash">{t('sale.cash')}</option><option value="wallet">{t('sale.payWallet')}</option><option value="card">{t('sale.card')}</option></select></Field>
      <Button tone="bad" big disabled={!ready} onClick={submit}>{t('ret.submit', { amount: money(quote.total) })}</Button></div></Panel>
  </Page>
}
