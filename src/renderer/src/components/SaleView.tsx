import { fmtDateTime, money } from '@shared/format'
import type { SaleDetail, SaleHead } from '@shared/types'
import { useState } from 'react'
import { attempt, call, t, useData } from '@/lib/api'
import { toast, useApp } from '@/lib/store'
import { Badge, Button, Field, Modal, TextInput, withOwnerPin } from './ui'

export const paidBy = (s: SaleHead): string =>
  [s.paid_cash - s.change_given > 0 && t('sale.cash'), s.paid_wallet > 0 && t('sale.wallet'), s.paid_card > 0 && t('sale.card')].filter(Boolean).join(' + ') || t('sale.cash')

export function SaleStatus({ s }: { s: SaleHead }) {
  return s.status === 'void' ? <Badge tone="bad">{t('hist.void')}</Badge> : s.refunded > 0 ? <Badge tone="warn">{t('hist.refunded', { amount: money(s.refunded) })}</Badge> : <Badge tone="good">{t('hist.completed')}</Badge>
}

export function SaleView({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const { user } = useApp()
  const { data: s, reload } = useData('sales.get', { id })
  const [voiding, setVoiding] = useState(false)
  const [reason, setReason] = useState('')
  if (!s) return null
  const doVoid = (x: SaleDetail): void => void withOwnerPin(async (ownerPin) => { await call('sales.void', { id: x.id, reason, ownerPin }) })
    .then((ok) => { if (ok) { toast(t('hist.voided')); setVoiding(false); reload(); onChanged() } })
  const line = (k: string, v: string, cls = '') => <div className={`flex justify-between py-0.5 ${cls}`}><span>{k}</span><span>{v}</span></div>
  return <Modal title={s.invoice_no ?? ''} onClose={onClose} footer={<>
    {user?.role === 'owner' && s.status === 'completed' && !voiding && <Button className="mr-auto text-bad" onClick={() => setVoiding(true)}>{t('hist.voidBtn')}</Button>}
    <Button tone="brand" data-autofocus onClick={() => void attempt(async () => { await call('print.reprint', { saleId: s.id }); toast(t('c.printed')) })}>{t('c.reprint')}</Button></>}>
    <div className="mb-3 flex items-center justify-between text-muted"><span>{fmtDateTime(s.created_at)}, {s.user_name}</span><SaleStatus s={s} /></div>
    <table className="tbl"><tbody>{s.items.map((i) => <tr key={i.id}><td>{i.label}{i.category_name && <span className="text-muted"> · {i.category_name}</span>}</td><td className="n">{i.unit_price} × {i.qty}</td><td className="n font-semibold">{money(i.line_total)}</td></tr>)}</tbody></table>
    <div className="mt-3">{s.discount > 0 && <>{line(t('sale.subtotal'), money(s.subtotal))}{line(t('sale.discount'), money(-s.discount))}</>}{line(t('c.total'), money(s.total), 'text-2xl font-bold')}
      {s.paid_cash > 0 && line(t('sale.received'), money(s.paid_cash))}{s.paid_wallet > 0 && line(t('sale.payWallet'), money(s.paid_wallet))}{s.paid_card > 0 && line(t('sale.card'), money(s.paid_card))}{s.change_given > 0 && line(t('sale.change'), money(s.change_given))}{s.void_reason && line(t('hist.void'), s.void_reason, 'text-bad')}</div>
    {voiding && <form className="mt-4 space-y-3 rounded-lg bg-bad-soft p-4" onSubmit={(e) => { e.preventDefault(); if (reason.trim()) doVoid(s) }}><p>{t('hist.voidHelp', { amount: money(s.total) })}</p><Field label={t('c.reason')}><TextInput autoFocus maxLength={200} value={reason} onChange={setReason} /></Field><div className="flex justify-end gap-2"><Button onClick={() => setVoiding(false)}>{t('c.cancel')}</Button><Button tone="bad" type="submit" disabled={!reason.trim()}>{t('hist.voidBtn')}</Button></div></form>}
  </Modal>
}
