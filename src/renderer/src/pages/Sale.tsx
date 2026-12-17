import { money } from '@shared/format'
import type { Category, HeldBill, OpenShift, Payment, Tier } from '@shared/types'
import { Banknote, CircleHelp, CreditCard, Maximize, Minus, Pause, Play, Plus, Smartphone, Split, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { HelpOverlay } from '@/components/HelpOverlay'
import { CashModal, CustomModal, DiscountModal, HeldModal, OtherPayModal, SplitModal } from '@/components/SaleModals'
import { ask, Badge, Button, windowOpen } from '@/components/ui'
import { ApiFail, attempt, call, showError, t } from '@/lib/api'
import { addTier, clearCart, getCart, loadHeld, removeLine, setCategory, setQty, subtotalOf, syncPrices, toInput, useCart, useCategory } from '@/lib/cart'
import { toast, useApp } from '@/lib/store'
import { OpenShiftForm } from './Shift'

type Window = 'cash' | 'wallet' | 'card' | 'split' | 'custom' | 'discount' | 'held' | 'help' | null
const QTY_PAUSE_MS = 1200

/** Letter or digit of the physical key, so shortcuts work with any keyboard layout. */
function plainKey(e: KeyboardEvent): string {
  if (e.shiftKey) return ''
  const m = /^(?:Digit|Numpad|Key)([0-9A-Z])$/.exec(e.code)
  return m ? m[1].toLowerCase() : ''
}

export function SalePage() {
  const { settings } = useApp()
  const cart = useCart()
  const category = useCategory()
  const [tiers, setTiers] = useState<Tier[]>([])
  const [cats, setCats] = useState<Category[]>([])
  const [shift, setShift] = useState<OpenShift | null | undefined>(undefined)
  const [held, setHeld] = useState<HeldBill[]>([])
  const [open, setOpen] = useState<Window>(null)
  const [last, setLast] = useState<{ change: number; invoiceNo: string } | null>(null)
  const [qtyText, setQtyText] = useState<string | null>(null)
  const [full, setFull] = useState(!!settings?.kiosk_sale)
  const qtyBuffer = useRef<string | null>(null)
  const qtyTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const saving = useRef(false)

  const subtotal = subtotalOf(cart)
  const total = subtotal - cart.discount
  const waiting = held.filter((h) => h.id !== cart.heldId) // the recalled bill on screen is not waiting
  const pieces = cart.lines.reduce((n, l) => n + l.qty, 0)

  const load = useCallback(async () => {
    const [tr, ct, sh, hd] = await Promise.all([call('tiers.list', { all: false }), call('categories.list', { all: false }), call('shift.current'), call('sales.held')])
    setTiers(tr); setCats(ct); setShift(sh); setHeld(hd)
    syncPrices(tr)
  }, [])
  useEffect(() => { void attempt(load) }, [load])
  useEffect(() => { void attempt(() => call('app.kiosk', { on: full })) }, [full])
  useEffect(() => () => { void call('app.kiosk', { on: false }).catch(() => undefined) }, [])

  const add = (tier: Tier): void => { setLast(null); addTier(tier) }

  const pay = async (payment: Payment): Promise<void> => {
    if (saving.current) return
    saving.current = true
    try {
      const c = getCart()
      const sum = subtotalOf(c) - c.discount
      const r = await call('sales.complete', { lines: toInput(c), discount: c.discount, approvalToken: c.token, heldId: c.heldId, payment, expectedTotal: sum })
      // The sale is in the database from here on; a printer problem can no longer lose it.
      clearCart(); setOpen(null)
      setLast({ change: r.change, invoiceNo: r.invoiceNo })
      toast(t('sale.saved', { no: r.invoiceNo }))
      if (settings?.auto_print) void call('print.sale', { saleId: r.id }).catch(() =>
        toast(t('c.printFailed'), 'bad', { label: t('c.reprint'), run: () => void attempt(() => call('print.sale', { saleId: r.id })) }))
      await load()
    } catch (e) {
      showError(e)
      if (e instanceof ApiFail && (e.key === 'err.priceChanged' || e.key === 'err.tierOff' || e.key === 'err.heldGone')) { setOpen(null); await attempt(load) }
    } finally { saving.current = false }
  }

  const hold = (): void => {
    if (!cart.lines.length) return
    void attempt(async () => {
      await call('sales.hold', { lines: toInput(cart), discount: cart.discount, approvalToken: cart.token, heldId: cart.heldId })
      clearCart(); setHeld(await call('sales.held')); toast(t('sale.held'))
    })
  }
  const openHeld = (): void => {
    if (cart.lines.length) return toast(t('sale.recallBusy'), 'warn')
    void attempt(async () => { setHeld(await call('sales.held')); setOpen('held') })
  }
  const recall = (id: number): void => void attempt(async () => {
    const bill = await call('sales.recall', { id })
    setOpen(null); setLast(null)
    loadHeld(bill); syncPrices(tiers)
  })
  const clear = (): void => { if (cart.lines.length) void ask(t('sale.clearAsk'), t('sale.clear')).then((ok) => { if (ok) clearCart() }) }
  const payWith = (w: Window): void => { if (cart.lines.length) setOpen(w) }

  const endQty = (): void => { clearTimeout(qtyTimer.current); qtyBuffer.current = null; setQtyText(null) }
  const typeQty = (digits: string): void => {
    qtyBuffer.current = digits; setQtyText(digits)
    if (digits && cart.lastKey) setQty(cart.lastKey, Number(digits))
    clearTimeout(qtyTimer.current)
    qtyTimer.current = setTimeout(endQty, digits ? QTY_PAUSE_MS : 4000)
  }

  const onKey = (e: KeyboardEvent): void => {
    if (windowOpen() || e.ctrlKey || e.altKey || e.metaKey) return
    const run = (fn: () => void): void => { e.preventDefault(); fn() }
    const digit = plainKey(e)
    if (qtyBuffer.current !== null) {
      if (/^\d$/.test(digit)) return run(() => typeQty((qtyBuffer.current + digit).slice(0, 3)))
      endQty()
      if (e.key === 'Enter' || e.key === 'Escape') return run(() => undefined)
    }
    switch (e.key) {
      case 'F2': return run(() => payWith('cash'))
      case 'F3': return run(() => payWith('wallet'))
      case 'F4': return run(() => payWith('card'))
      case 'F5': return run(() => payWith('split'))
      case 'F6': return run(hold)
      case 'F7': return run(openHeld)
      case 'F8': return run(() => payWith('discount'))
      case 'Delete': return run(() => { if (cart.lastKey) removeLine(cart.lastKey) })
      case 'Escape': return run(clear)
      case '*': return run(() => { if (cart.lastKey) typeQty('') })
      case '+': return run(() => setOpen('custom'))
    }
    const hit = digit && tiers.find((x) => x.shortcut_key === digit)
    if (hit) run(() => add(hit))
  }
  const keyRef = useRef(onKey)
  keyRef.current = onKey
  useEffect(() => {
    if (!shift) return
    const h = (e: KeyboardEvent): void => keyRef.current(e)
    window.addEventListener('keydown', h)
    return () => { window.removeEventListener('keydown', h); clearTimeout(qtyTimer.current) }
  }, [shift])

  if (shift === undefined) return <p className="grid h-full place-items-center text-muted">{t('c.loading')}</p>
  if (shift === null) return <div className="grid h-full place-items-center p-6"><OpenShiftForm focus onOpened={() => void attempt(load)} /></div>

  // Buttons must not take focus, or Enter would press them again.
  const noFocus = { tabIndex: -1, onMouseDown: (e: React.MouseEvent) => e.preventDefault() }
  const has = cart.lines.length > 0
  const columns = Math.ceil(Math.sqrt((tiers.length + 1) * 1.3)) // keeps the block of buttons even on wide screens

  return <div className="flex h-full gap-3 p-3">
    <section className="flex min-w-0 flex-[65] flex-col gap-3">
      <div className="grid min-h-0 flex-1 auto-rows-[minmax(118px,1fr)] gap-3 overflow-auto" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(max(190px, calc((100% - ${(columns - 1) * 12}px) / ${columns})), 1fr))` }}>
        {tiers.map((x) => <button key={x.id} {...noFocus} onClick={() => add(x)} style={{ background: x.color }} className="relative flex min-w-0 flex-col items-center justify-center rounded-xl p-3 text-white shadow-[inset_0_-5px_0_rgb(0_0_0/.22)] hover:brightness-110 active:translate-y-0.5 active:shadow-none">
          {x.shortcut_key && <span className="absolute top-2 left-2 grid size-8 place-items-center rounded bg-black/30 font-bold uppercase">{x.shortcut_key}</span>}
          <span className="text-[44px] leading-none font-extrabold">{x.price.toLocaleString('en-US')}</span>
          {x.label.replace(/\D/g, '') !== String(x.price) && <span className="mt-1 max-w-full truncate text-lg font-semibold">{x.label}</span>}
          <span className={`absolute right-2 bottom-2.5 rounded px-1.5 font-semibold ${x.stock_qty <= x.low_stock_alert ? 'bg-white text-bad' : 'bg-black/30'}`}>{t('sale.left', { n: x.stock_qty })}</span>
        </button>)}
        <button {...noFocus} onClick={() => setOpen('custom')} className="relative flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#6d808d] bg-panel text-xl font-bold hover:bg-soft"><span className="absolute top-2 left-2 grid size-8 place-items-center rounded bg-page font-bold">+</span><Plus className="size-9" />{t('sale.custom')}</button>
      </div>
      {settings?.categories_enabled && cats.length > 0 && <div className="flex flex-wrap gap-2">{[null, ...cats].map((c) => {
        const on = (category?.id ?? null) === (c?.id ?? null)
        return <button key={c?.id ?? 0} {...noFocus} aria-pressed={on} onClick={() => setCategory(c && { id: c.id, name: c.name })} className={`min-h-11 rounded-full border-2 px-4 font-semibold ${on ? 'border-brand bg-brand text-white' : 'border-[#8496a3] bg-panel hover:bg-soft'}`}>{c?.name ?? t('sale.noCategory')}</button>
      })}</div>}
    </section>

    <aside className="flex min-w-[400px] flex-[35] flex-col rounded-xl border border-line bg-panel">
      <div className="flex items-center justify-between border-b border-line py-1.5 pr-2 pl-4"><span className="font-semibold text-muted">{t('sale.pieces', { n: pieces })}</span><span className="flex">
        <Button {...noFocus} tone="quiet" className="px-2.5" title={`${t('sale.help')} (F1)`} aria-label={t('sale.help')} onClick={() => setOpen('help')}><CircleHelp className="size-5" /></Button>
        <Button {...noFocus} tone="quiet" className="px-2.5" title={t('sale.kiosk')} aria-label={t('sale.kiosk')} aria-pressed={full} onClick={() => setFull(!full)}><Maximize className="size-5" /></Button>
        <Button {...noFocus} tone="quiet" className="px-2.5 text-bad" disabled={!has} title={`${t('sale.clear')} (Esc)`} aria-label={t('sale.clear')} onClick={clear}><Trash2 className="size-5" /></Button></span></div>
      <CartLines empty={last ? <div><div className="text-xl text-muted">{t('sale.lastChange')}</div><div className="text-6xl font-extrabold text-good">{money(last.change)}</div><div className="mt-1 text-muted">{last.invoiceNo}</div></div> : t('sale.empty')} />
      {qtyText !== null && <div className="flex items-center justify-between bg-warn-soft px-4 py-2 font-bold text-warn"><span>{t('sale.qtyMode')}</span><span className="text-2xl">× {qtyText || '…'}</span></div>}
      <div className="border-t-2 border-line px-4 pt-2">
        {cart.discount > 0 && <><div className="flex justify-between"><span>{t('sale.subtotal')}</span><span>{money(subtotal)}</span></div><div className="flex justify-between font-semibold text-bad"><span>{t('sale.discount')}</span><span>{money(-cart.discount)}</span></div></>}
        <div className="flex items-baseline justify-between"><span className="text-xl font-bold">{t('sale.total')}</span><span data-testid="total" className="text-[54px] leading-[1.15] font-extrabold">{money(total)}</span></div>
      </div>
      <div className="grid grid-cols-3 gap-2 p-3">
        <Button {...noFocus} tone="good" disabled={!has} className="col-span-3 min-h-16 text-2xl" onClick={() => setOpen('cash')}><Banknote className="size-7" />{t('sale.payCash')} <Key k="F2" /></Button>
        <Pay icon={<Smartphone className="size-5 shrink-0" />} label={t('sale.wallet')} k="F3" onClick={() => setOpen('wallet')} /><Pay icon={<CreditCard className="size-5 shrink-0" />} label={t('sale.card')} k="F4" onClick={() => setOpen('card')} /><Pay icon={<Split className="size-5 shrink-0" />} label={t('sale.split')} k="F5" onClick={() => setOpen('split')} />
        <Button {...noFocus} disabled={!has} className="px-1" onClick={hold}><Pause className="size-5" />{t('sale.hold')}</Button>
        <Button {...noFocus} disabled={!waiting.length} className="px-1" onClick={openHeld}><Play className="size-5" />{t('sale.recall')}{waiting.length > 0 && <Badge tone="warn">{waiting.length}</Badge>}</Button>
        <Button {...noFocus} disabled={!has} className="px-1" onClick={() => setOpen('discount')}>{t('sale.discount')}</Button>
      </div>
    </aside>

    {open === 'cash' && <CashModal total={total} onPay={pay} onClose={() => setOpen(null)} />}
    {(open === 'wallet' || open === 'card') && <OtherPayModal kind={open} total={total} onPay={pay} onClose={() => setOpen(null)} />}
    {open === 'split' && <SplitModal total={total} onPay={pay} onClose={() => setOpen(null)} />}
    {open === 'custom' && <CustomModal onClose={() => setOpen(null)} onAdded={() => setLast(null)} />}
    {open === 'discount' && <DiscountModal subtotal={subtotal} onClose={() => setOpen(null)} />}
    {open === 'held' && <HeldModal bills={waiting} onRecall={recall} onChanged={() => void attempt(async () => setHeld(await call('sales.held')))} onClose={() => setOpen(null)} />}
    {open === 'help' && <HelpOverlay onClose={() => setOpen(null)} />}
  </div>

  function Pay({ icon, label, k, onClick }: { icon: ReactNode; label: string; k: string; onClick: () => void }) {
    return <Button {...noFocus} tone="brand" disabled={!has} className="min-h-14 gap-1.5 px-1 text-lg" onClick={onClick}>{icon}{label}<Key k={k} /></Button>
  }
}
const Key = ({ k }: { k: string }) => <kbd className="rounded bg-black/25 px-1.5 font-sans text-base font-semibold">{k}</kbd>

function CartLines({ empty }: { empty: ReactNode }) {
  const { lines, lastKey } = useCart()
  const box = useRef<HTMLUListElement>(null)
  useEffect(() => { box.current?.querySelector('[data-last]')?.scrollIntoView({ block: 'nearest' }) }, [lastKey, lines.length])
  if (!lines.length) return <div className="grid min-h-0 flex-1 place-items-center p-6 text-center text-xl text-muted">{empty}</div>
  const b = 'grid size-11 shrink-0 place-items-center rounded-md border border-[#8496a3] bg-panel hover:bg-soft'
  return <ul ref={box} className="min-h-0 flex-1 overflow-auto">{lines.map((l) => {
    const last = l.key === lastKey
    return <li key={l.key} data-last={last || undefined} className={`flex items-center gap-1.5 border-b border-line py-1.5 pr-1 pl-3 ${last ? 'bg-soft shadow-[inset_5px_0_0_var(--color-brand)]' : ''}`}>
      <div className="min-w-0 flex-1"><div className="truncate text-lg leading-tight font-bold">{l.label}</div>{(l.categoryName || l.tierId === null) && <div className="truncate leading-tight text-muted">{l.categoryName ?? `@ ${l.price}`}</div>}</div>
      <button tabIndex={-1} onMouseDown={(e) => e.preventDefault()} aria-label={t('sale.less')} className={b} onClick={() => (l.qty > 1 ? setQty(l.key, l.qty - 1) : removeLine(l.key))}><Minus /></button>
      <span className="w-10 text-center text-xl font-bold">{l.qty}</span>
      <button tabIndex={-1} onMouseDown={(e) => e.preventDefault()} aria-label={t('sale.more')} className={b} onClick={() => setQty(l.key, l.qty + 1)}><Plus /></button>
      <span className="w-20 text-right text-lg font-bold">{(l.price * l.qty).toLocaleString('en-US')}</span>
      <button tabIndex={-1} onMouseDown={(e) => e.preventDefault()} aria-label={t('sale.remove')} className="grid size-9 shrink-0 place-items-center rounded text-bad hover:bg-bad-soft" onClick={() => removeLine(l.key)}><X /></button>
    </li>
  })}</ul>
}
