import { DEFAULT_PRICES } from '@shared/constants'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { refreshApp } from '@/App'
import { Button, Field, NumInput, TextInput } from '@/components/ui'
import { attempt, call, t } from '@/lib/api'
import { toast } from '@/lib/store'

interface Row { price: number | null; cost: number | null }

export function SetupPage() {
  const [step, setStep] = useState(0)
  const [shop, setShop] = useState({ name: '', address: '', phone: '' })
  const [owner, setOwner] = useState({ name: '', username: '', pin: '', pin2: '' })
  const [rows, setRows] = useState<Row[]>(DEFAULT_PRICES.map((price) => ({ price, cost: null })))
  const [busy, setBusy] = useState(false)
  const bad = (msg: string): void => toast(msg, 'bad')

  const next = async (): Promise<void> => {
    if (step === 0) return shop.name.trim() ? setStep(1) : bad(t('err.required'))
    if (step === 1) {
      if (!owner.name.trim() || !owner.username.trim()) return bad(t('err.required'))
      if (!/^\d{4,6}$/.test(owner.pin)) return bad(t('err.pinFormat'))
      if (owner.pin !== owner.pin2) return bad(t('setup.pinMismatch'))
      return setStep(2)
    }
    const tiers = rows.filter((r): r is { price: number; cost: number | null } => !!r.price)
    if (!tiers.length) return bad(t('err.emptyList'))
    setBusy(true)
    await attempt(async () => {
      await call('setup.complete', {
        shop_name: shop.name, shop_address: shop.address, shop_phone: shop.phone, owner_name: owner.name, username: owner.username, pin: owner.pin,
        tiers: tiers.map((r) => ({ label: `Rs ${r.price.toLocaleString('en-US')}`, price: r.price, cost_price: r.cost ?? 0 }))
      })
      await refreshApp()
    })
    setBusy(false)
  }
  const pinField = (k: 'pin' | 'pin2') => <input className="field" type="password" inputMode="numeric" maxLength={6} value={owner[k]} onChange={(e) => setOwner({ ...owner, [k]: e.target.value.replace(/\D/g, '') })} />
  const steps = [t('setup.shop'), t('setup.owner'), t('setup.tiers')]

  return <div className="h-full overflow-auto p-6"><form className="mx-auto max-w-2xl" onSubmit={(e) => { e.preventDefault(); void next() }}>
    <h1 className="text-3xl font-bold">{t('setup.title')}</h1>
    <ol className="my-5 flex gap-2">{steps.map((s, i) => <li key={s} className={`flex-1 border-t-4 pt-2 font-semibold ${i <= step ? 'border-brand text-ink' : 'border-line text-muted'}`}>{i + 1}. {s}</li>)}</ol>
    <div className="space-y-4 rounded-lg border border-line bg-panel p-5" key={step}>
      {step === 0 && <><Field label={t('setup.shopName')}><TextInput autoFocus maxLength={60} value={shop.name} onChange={(name) => setShop({ ...shop, name })} /></Field><Field label={t('setup.address')}><TextInput maxLength={160} value={shop.address} onChange={(address) => setShop({ ...shop, address })} /></Field><Field label={t('c.phone')}><TextInput maxLength={40} value={shop.phone} onChange={(phone) => setShop({ ...shop, phone })} /></Field></>}
      {step === 1 && <><div className="grid grid-cols-2 gap-4"><Field label={t('setup.ownerName')}><TextInput autoFocus maxLength={40} value={owner.name} onChange={(name) => setOwner({ ...owner, name })} /></Field><Field label={t('setup.username')}><TextInput maxLength={30} value={owner.username} onChange={(username) => setOwner({ ...owner, username })} /></Field><Field label={t('setup.pin')}>{pinField('pin')}</Field><Field label={t('setup.pin2')}>{pinField('pin2')}</Field></div><p className="text-muted">{t('setup.pinHelp')}</p></>}
      {step === 2 && <><p className="text-muted">{t('setup.tiersHelp')}</p><div className="grid grid-cols-[1fr_1fr_auto] gap-2"><span className="font-semibold">{t('tier.price')}</span><span className="font-semibold">{t('tier.cost')}</span><span />
        {rows.map((r, i) => <div key={i} className="contents"><NumInput aria-label={`${t('tier.price')} ${i + 1}`} value={r.price} onChange={(price) => setRows(rows.map((x, j) => (j === i ? { ...x, price } : x)))} /><NumInput aria-label={`${t('tier.cost')} ${i + 1}`} placeholder="0" value={r.cost} onChange={(cost) => setRows(rows.map((x, j) => (j === i ? { ...x, cost } : x)))} /><Button tone="quiet" aria-label={t('c.delete')} onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 className="size-5" /></Button></div>)}</div>
        <Button onClick={() => setRows([...rows, { price: null, cost: null }])}><Plus className="size-5" />{t('setup.addTier')}</Button></>}
    </div>
    <div className="mt-5 flex items-center justify-between"><div>{step > 0 ? <Button big onClick={() => setStep(step - 1)}>{t('c.back')}</Button> : <Button tone="quiet" onClick={() => void attempt(() => call('setup.restore'))}>{t('setup.restore')}</Button>}</div>
      <Button big tone="brand" type="submit" disabled={busy}>{step === 2 ? t('setup.finish') : t('c.next')}</Button></div>
  </form></div>
}
