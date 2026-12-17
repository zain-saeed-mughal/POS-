import { fmtTime, money } from '@shared/format'
import type { HeldBill, Payment } from '@shared/types'
import { Delete } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { attempt, call, t } from '@/lib/api'
import { addCustom, setDiscount } from '@/lib/cart'
import { toast } from '@/lib/store'
import { ask, Button, Field, Modal, NumInput, withOwnerPin } from './ui'

type PayProps = { total: number; onPay: (p: Payment) => Promise<void>; onClose: () => void }
const ZERO: Payment = { cash: 0, wallet: 0, card: 0 }

/** Disables the confirm button while the sale is being written, so a double press cannot save twice. */
function useSubmit(fn: () => Promise<void>): { busy: boolean; submit: (e?: FormEvent) => void } {
  const [busy, setBusy] = useState(false)
  return { busy, submit: (e) => { e?.preventDefault(); if (busy) return; setBusy(true); void fn().finally(() => setBusy(false)) } }
}

function Keys({ value, onChange }: { value: number | null; onChange: (n: number | null) => void }) {
  const b = 'h-14 rounded-md border border-line bg-page text-2xl font-bold hover:bg-soft'
  const tap = (k: string): void => onChange(Number(`${value ?? ''}${k}`.slice(0, 7)) || null)
  return <div className="grid grid-cols-3 gap-2">{['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'].map((k) => <button type="button" key={k} tabIndex={-1} onMouseDown={(e) => e.preventDefault()} className={b} onClick={() => tap(k)}>{k}</button>)}
    <button type="button" tabIndex={-1} aria-label="Backspace" onMouseDown={(e) => e.preventDefault()} className={`${b} grid place-items-center`} onClick={() => onChange(value === null ? null : Math.floor(value / 10) || null)}><Delete /></button></div>
}

export function CashModal({ total, onPay, onClose }: PayProps) {
  const [got, setGot] = useState<number | null>(null)
  const cash = got ?? total // empty = exact amount, so F2 then Enter is enough
  const change = cash - total
  const { busy, submit } = useSubmit(async () => { if (change >= 0) await onPay({ ...ZERO, cash }) })
  return <Modal title={`${t('sale.payCash')} — ${money(total)}`} onClose={onClose} wide><form onSubmit={submit} className="grid grid-cols-[1fr_280px] gap-6">
    <div className="flex flex-col gap-4">
      <Field label={t('sale.received')} help={t('sale.enterExact')}><NumInput value={got} onChange={setGot} placeholder={total.toLocaleString('en-US')} className="h-16! text-3xl! font-bold" /></Field>
      <div className="grid grid-cols-4 gap-2"><Button className="min-h-14" onClick={() => setGot(total)}>{t('sale.exact')}</Button>{[500, 1000, 5000].map((n) => <Button key={n} className="min-h-14" disabled={n < total} onClick={() => setGot(n)}>{money(n)}</Button>)}</div>
      <div className={`grid flex-1 place-content-center rounded-lg py-3 text-center ${change < 0 ? 'bg-bad-soft text-bad' : 'bg-good-soft text-good'}`} aria-live="polite"><div className="text-xl font-semibold">{change < 0 ? t('sale.short') : t('sale.change')}</div><div data-testid="change" className="text-7xl font-extrabold">{money(Math.abs(change))}</div></div>
    </div>
    <div className="flex flex-col gap-3"><Keys value={got} onChange={setGot} /><Button type="submit" tone="good" big className="flex-1" disabled={busy || change < 0}>{t('sale.confirm')}</Button></div>
  </form></Modal>
}

export function OtherPayModal({ kind, total, onPay, onClose }: PayProps & { kind: 'wallet' | 'card' }) {
  const { busy, submit } = useSubmit(() => onPay({ ...ZERO, [kind]: total }))
  return <Modal title={t(kind === 'wallet' ? 'sale.payWallet' : 'sale.payCard')} onClose={onClose}><form onSubmit={submit} className="text-center"><div className="text-7xl font-extrabold">{money(total)}</div><p className="my-5 text-lg text-muted">{t('sale.walletAsk', { amount: money(total) })}</p><Button data-autofocus type="submit" tone="good" big className="w-full" disabled={busy}>{t('sale.confirm')}</Button></form></Modal>
}

export function SplitModal({ total, onPay, onClose }: PayProps) {
  const [p, setP] = useState<Record<keyof Payment, number | null>>({ wallet: null, card: null, cash: null })
  const other = (p.wallet ?? 0) + (p.card ?? 0)
  const cash = p.cash ?? Math.max(0, total - other) // cash left empty = whatever remains
  const diff = cash + other - total
  const over = other > total
  const { busy, submit } = useSubmit(async () => { if (!over && diff >= 0) await onPay({ wallet: p.wallet ?? 0, card: p.card ?? 0, cash }) })
  return <Modal title={`${t('sale.paySplit')} — ${money(total)}`} onClose={onClose}><form onSubmit={submit} className="space-y-4">
    {(['wallet', 'card', 'cash'] as const).map((k) => <Field key={k} label={k === 'wallet' ? t('sale.payWallet') : t(k === 'card' ? 'sale.card' : 'sale.received')}><NumInput value={p[k]} placeholder={k === 'cash' ? String(cash) : '0'} onChange={(v) => setP({ ...p, [k]: v })} className="h-14! text-2xl! font-bold" /></Field>)}
    <div className={`flex items-baseline justify-between rounded-lg px-4 py-3 ${over || diff < 0 ? 'bg-bad-soft text-bad' : 'bg-good-soft text-good'}`}><span className="text-lg font-semibold">{over ? t('err.overpaid') : diff < 0 ? t('sale.remaining') : t('sale.change')}</span>{!over && <span className="text-4xl font-extrabold">{money(Math.abs(diff))}</span>}</div>
    <Button type="submit" tone="good" big className="w-full" disabled={busy || over || diff < 0}>{t('sale.confirm')}</Button></form></Modal>
}

export function CustomModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const [n, setN] = useState<number | null>(null)
  return <Modal title={t('sale.customTitle')} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (n && n <= 1_000_000) { addCustom(n); onAdded(); onClose() } }}><NumInput aria-label={t('c.amount')} value={n} onChange={setN} placeholder="0" className="h-20! text-5xl! font-extrabold" /><Keys value={n} onChange={setN} /><Button type="submit" tone="brand" big className="w-full" disabled={!n || n > 1_000_000}>{t('c.add')}</Button></form></Modal>
}

export function DiscountModal({ subtotal, onClose }: { subtotal: number; onClose: () => void }) {
  const [n, setN] = useState<number | null>(null)
  const ok = !!n && n <= subtotal
  return <Modal title={t('sale.discountTitle')} onClose={onClose}><form className="space-y-4" onSubmit={(e) => {
    e.preventDefault()
    if (!ok) return
    void withOwnerPin(async (pin) => { setDiscount(n, (await call('auth.approveDiscount', { pin, amount: n, subtotal })).token) }).then((done) => { if (done) onClose() })
  }}><Field label={t('c.amount')}><NumInput value={n} onChange={setN} placeholder="0" className="h-16! text-4xl! font-bold" /></Field>
    <div className="grid grid-cols-3 gap-2">{[5, 10, 20].map((p) => <Button key={p} onClick={() => setN(Math.floor((subtotal * p) / 100) || null)}>{p}%</Button>)}</div>
    <div className={`flex justify-between text-xl font-bold ${n && !ok ? 'text-bad' : ''}`}><span>{n && !ok ? t('err.discountTooBig') : t('sale.total')}</span><span>{money(subtotal - (n ?? 0))}</span></div>
    <Button type="submit" tone="brand" big className="w-full" disabled={!ok}>{t('pin.title')}</Button></form></Modal>
}

export function HeldModal({ bills, onRecall, onChanged, onClose }: { bills: HeldBill[]; onRecall: (id: number) => void; onChanged: () => void; onClose: () => void }) {
  return <Modal title={t('sale.heldTitle')} onClose={onClose} wide>{!bills.length ? <p className="py-6 text-center text-muted">{t('sale.heldNone')}</p> : <ul className="space-y-2">{bills.map((b, i) =>
    <li key={b.id} className="flex items-center gap-4 rounded-lg border border-line p-3"><span className="w-24 text-lg font-bold">{fmtTime(b.created_at)}</span><span className="flex-1 text-muted">{b.user_name}, {t('sale.pieces', { n: b.pieces })}</span><span className="text-2xl font-bold">{money(b.total)}</span>
      <Button tone="quiet" className="text-bad" onClick={() => void ask(t('sale.discardAsk'), t('sale.discard')).then((ok) => { if (ok) void attempt(async () => { await call('sales.discardHeld', { id: b.id }); toast(t('c.saved')); onChanged() }) })}>{t('sale.discard')}</Button>
      <Button tone="brand" data-autofocus={i === 0 || undefined} onClick={() => onRecall(b.id)}>{t('sale.recall')}</Button></li>)}</ul>}</Modal>
}
