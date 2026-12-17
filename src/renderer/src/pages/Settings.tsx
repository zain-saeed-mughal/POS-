import type { Lang, Settings } from '@shared/types'
import { useState } from 'react'
import { Button, Field, NumInput, Page, Panel, TextInput, Toggle } from '@/components/ui'
import { attempt, call, t, useData } from '@/lib/api'
import { toast, useApp } from '@/lib/store'

export function SettingsPage() {
  const saved = useApp((s) => s.settings)
  const isDev = useApp((s) => s.state?.isDev)
  const [s, setS] = useState<Settings | null>(saved)
  const { data: printers } = useData('print.printers')
  const { data: logo, reload: reloadLogo } = useData('settings.logo')
  const [lock, setLock] = useState<number | null>(saved?.auto_lock_minutes ?? 10)
  const [days, setDays] = useState<number | null>(saved?.return_days_limit ?? 3)
  if (!s) return null
  const put = (p: Partial<Settings>): void => setS({ ...s, ...p })
  const save = async (): Promise<boolean> => !!(await attempt(async () => {
    const next = await call('settings.save', { ...s, auto_lock_minutes: lock ?? 0, return_days_limit: days ?? -1 })
    const state = useApp.getState().state
    setS(next)
    useApp.setState({ settings: next, lang: next.language, state: state && { ...state, shopName: next.shop_name, language: next.language } })
    return true
  }))
  return <Page title={t('nav.settings')} actions={<Button tone="brand" big onClick={() => void save().then((ok) => { if (ok) toast(t('c.saved')) })}>{t('c.save')}</Button>}><div className="grid grid-cols-2 items-start gap-4">
    <Panel title={t('set.shop')}><div className="space-y-4"><Field label={t('setup.shopName')}><TextInput maxLength={60} value={s.shop_name} onChange={(shop_name) => put({ shop_name })} /></Field><Field label={t('setup.address')}><TextInput maxLength={160} value={s.shop_address} onChange={(shop_address) => put({ shop_address })} /></Field><Field label={t('c.phone')}><TextInput maxLength={40} value={s.shop_phone} onChange={(shop_phone) => put({ shop_phone })} /></Field>
      <div><span className="mb-1 block font-semibold">{t('set.logo')}</span><div className="flex items-center gap-3">{logo && <img src={logo} alt="" className="h-16 max-w-40 rounded border border-line object-contain" />}<Button onClick={() => void attempt(async () => { await call('settings.pickLogo'); reloadLogo() })}>{t('set.pickLogo')}</Button>{logo && <Button tone="quiet" onClick={() => void attempt(async () => { await call('settings.removeLogo'); reloadLogo() })}>{t('set.removeLogo')}</Button>}</div></div></div></Panel>
    <Panel title={t('set.receipt')}><div className="space-y-4"><Field label={t('set.printer')}><select className="field" value={s.printer_name} onChange={(e) => put({ printer_name: e.target.value })}><option value="">{t('set.defaultPrinter')}</option>{s.printer_name && !printers?.some((p) => p.name === s.printer_name) && <option value={s.printer_name}>{s.printer_name} (?)</option>}{printers?.map((p) => <option key={p.name} value={p.name}>{p.displayName}</option>)}</select></Field>
      <div className="flex items-end gap-4"><Field label={t('set.width')} className="flex-1"><select className="field" value={s.receipt_width_mm} onChange={(e) => put({ receipt_width_mm: Number(e.target.value) as 58 | 80 })}><option value={80}>80 mm</option><option value={58}>58 mm</option></select></Field><Button className="min-h-12" onClick={() => void save().then((ok) => { if (ok) void attempt(async () => { await call('print.test'); toast(t('c.printed')) }) })}>{t('set.test')}</Button></div>
      <Field label={t('set.footer')}><TextInput maxLength={300} value={s.receipt_footer} onChange={(receipt_footer) => put({ receipt_footer })} /></Field><Toggle on={s.auto_print} onChange={(auto_print) => put({ auto_print })} label={t('set.autoPrint')} /></div></Panel>
    <Panel title={t('set.rules')}><div className="space-y-3"><Toggle on={s.categories_enabled} onChange={(categories_enabled) => put({ categories_enabled })} label={t('cat.enabled')} /><Toggle on={s.allow_negative_stock} onChange={(allow_negative_stock) => put({ allow_negative_stock })} label={t('set.negative')} /><Toggle on={s.cashier_expenses} onChange={(cashier_expenses) => put({ cashier_expenses })} label={t('set.cashierExp')} /><div className="grid grid-cols-2 gap-4"><Field label={t('set.returnDays')}><NumInput value={days} onChange={setDays} /></Field><Field label={t('set.prefix')}><TextInput maxLength={6} className="uppercase" value={s.invoice_prefix} onChange={(x) => put({ invoice_prefix: x.replace(/[^a-z0-9]/gi, '').toUpperCase() })} /></Field></div></div></Panel>
    <Panel title={t('set.app')}><div className="space-y-4"><Field label={t('set.language')}><select className="field" value={s.language} onChange={(e) => put({ language: e.target.value as Lang })}><option value="en">English</option><option value="ur">Roman Urdu</option></select></Field><Field label={t('set.lock')}><NumInput value={lock} onChange={setLock} /></Field><Toggle on={s.kiosk_sale} onChange={(kiosk_sale) => put({ kiosk_sale })} label={t('set.kiosk')} />
      {isDev && <div className="border-t border-line pt-4"><Button onClick={() => void attempt(async () => { await call('demo.load'); toast(t('c.saved')) })}>{t('set.demo')}</Button><p className="mt-1 text-muted">{t('set.demoHelp')}</p></div>}</div></Panel>
  </div></Page>
}
