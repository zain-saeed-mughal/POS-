import { money } from '@shared/format'
import type { Category, Tier, TierInput } from '@shared/types'
import { ArrowDown, ArrowUp, Plus } from 'lucide-react'
import { useState } from 'react'
import { ask, Badge, Button, Field, Modal, NumInput, Page, Panel, TextInput, Toggle } from '@/components/ui'
import { attempt, call, t, useData } from '@/lib/api'
import { toast, useApp } from '@/lib/store'

const COLORS = ['#0f766e', '#1d4ed8', '#b91c1c', '#7e22ce', '#b45309', '#15803d', '#be185d', '#0e7490', '#4338ca', '#a16207', '#374151']

function Move({ first, last, onMove }: { first: boolean; last: boolean; onMove: (by: -1 | 1) => void }) {
  return <span className="inline-flex"><Button tone="quiet" className="px-2" aria-label={t('c.up')} disabled={first} onClick={() => onMove(-1)}><ArrowUp className="size-5" /></Button><Button tone="quiet" className="px-2" aria-label={t('c.down')} disabled={last} onClick={() => onMove(1)}><ArrowDown className="size-5" /></Button></span>
}
const swapped = (ids: number[], i: number, by: number): number[] => { const a = [...ids]; [a[i], a[i + by]] = [a[i + by], a[i]]; return a }

export function TiersPage() {
  const tiers = useData('tiers.list', { all: true })
  const [edit, setEdit] = useState<Tier | 'new' | null>(null)
  const list = tiers.data ?? []
  const act = (fn: () => Promise<unknown>): void => void attempt(async () => { await fn(); tiers.reload() })
  return <Page title={t('nav.tiers')} actions={<Button tone="brand" onClick={() => setEdit('new')}><Plus className="size-5" />{t('tier.add')}</Button>}>
    <Panel title={t('tier.title')}><table className="tbl"><thead><tr><th>{t('tier.label')}</th><th className="n">{t('tier.price')}</th><th className="n">{t('tier.cost')}</th><th className="n">{t('tier.alert')}</th><th>{t('tier.key')}</th><th>{t('c.status')}</th><th /></tr></thead><tbody>{list.map((x, i) => <tr key={x.id} className={x.is_active ? '' : 'text-muted'}>
      <td className="text-lg font-semibold"><span className="mr-2 inline-block size-5 rounded align-[-3px]" style={{ background: x.color }} />{x.label}</td><td className="n text-lg font-semibold">{money(x.price)}</td><td className="n">{x.cost_price ? money(x.cost_price) : '—'}</td><td className="n">{x.low_stock_alert}</td><td className="uppercase">{x.shortcut_key ?? '—'}</td><td><Badge tone={x.is_active ? 'good' : 'plain'}>{t(x.is_active ? 'c.active' : 'c.inactive')}</Badge></td>
      <td className="n"><Move first={i === 0} last={i === list.length - 1} onMove={(by) => act(() => call('tiers.order', { ids: swapped(list.map((y) => y.id), i, by) }))} /><Button onClick={() => setEdit(x)}>{t('c.edit')}</Button></td></tr>)}</tbody></table></Panel>
    <Categories />
    {edit && <TierForm tier={edit === 'new' ? null : edit} count={list.length} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); tiers.reload(); toast(t('c.saved')) }} />}
  </Page>
}

function TierForm({ tier, count, onClose, onSaved }: { tier: Tier | null; count: number; onClose: () => void; onSaved: () => void }) {
  const [label, setLabel] = useState(tier?.label ?? '')
  const [price, setPrice] = useState<number | null>(tier?.price ?? null)
  const [cost, setCost] = useState<number | null>(tier?.cost_price || null)
  const [alert, setAlert] = useState<number | null>(tier?.low_stock_alert ?? 20)
  const [key, setKey] = useState(tier?.shortcut_key ?? '')
  const [color, setColor] = useState(tier?.color ?? COLORS[count % 10])
  const [active, setActive] = useState(tier ? !!tier.is_active : true)
  const save = (): void => void attempt(async () => {
    const x: TierInput = { id: tier?.id, label: label.trim() || `Rs ${(price ?? 0).toLocaleString('en-US')}`, price: price ?? 0, cost_price: cost ?? 0, low_stock_alert: alert ?? 0, shortcut_key: key || null, color, is_active: active }
    await call('tiers.save', x); onSaved()
  })
  return <Modal title={t(tier ? 'tier.edit' : 'tier.add')} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save() }}>
    <div className="grid grid-cols-2 gap-4"><Field label={t('tier.price')}><NumInput value={price} onChange={setPrice} /></Field><Field label={t('tier.cost')}><NumInput value={cost} onChange={setCost} placeholder="0" /></Field><Field label={t('tier.label')}><TextInput maxLength={30} placeholder={price ? `Rs ${price.toLocaleString('en-US')}` : ''} value={label} onChange={setLabel} /></Field><Field label={t('tier.alert')}><NumInput value={alert} onChange={setAlert} /></Field><Field label={t('tier.key')}><TextInput maxLength={1} className="uppercase" value={key} onChange={(k) => setKey(k.replace(/[^a-z0-9]/gi, '').toLowerCase())} /></Field></div>
    <div><span className="mb-1 block font-semibold">{t('tier.color')}</span><div className="flex flex-wrap gap-2">{COLORS.map((c) => <button key={c} type="button" aria-label={c} aria-pressed={c === color} onClick={() => setColor(c)} style={{ background: c }} className={`size-11 rounded-md ${c === color ? 'ring-4 ring-[#1d6fd8] ring-offset-2' : ''}`} />)}</div></div>
    <Toggle on={active} onChange={setActive} label={t('c.active')} />
    <div className="flex justify-between">{tier ? <Button tone="quiet" className="text-bad" onClick={() => void ask(t('tier.deleteAsk', { name: tier.label }), t('c.delete')).then((ok) => { if (ok) void attempt(async () => { await call('tiers.delete', { id: tier.id }); onSaved() }) })}>{t('c.delete')}</Button> : <span />}<Button type="submit" tone="brand" big disabled={!price}>{t('c.save')}</Button></div></form></Modal>
}

function Categories() {
  const { settings } = useApp()
  const cats = useData('categories.list', { all: true })
  const [name, setName] = useState('')
  const list = cats.data ?? []
  const act = (fn: () => Promise<unknown>): void => void attempt(async () => { await fn(); cats.reload() })
  return <Panel title={t('cat.title')}>
    {settings && <Toggle on={settings.categories_enabled} label={t('cat.enabled')} onChange={(on) => void attempt(async () => useApp.setState({ settings: await call('settings.save', { categories_enabled: on }) }))} />}
    <table className="tbl my-2"><tbody>{list.map((c, i) => <CategoryRow key={`${c.id}-${c.name}`} c={c} first={i === 0} last={i === list.length - 1} act={act} onMove={(by) => act(() => call('categories.order', { ids: swapped(list.map((y) => y.id), i, by) }))} />)}</tbody></table>
    <form className="flex max-w-lg gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) act(async () => { await call('categories.save', { name, is_active: true }); setName('') }) }}><TextInput maxLength={30} aria-label={t('cat.new')} placeholder={t('cat.new')} value={name} onChange={setName} /><Button type="submit" tone="brand" className="min-h-12">{t('c.add')}</Button></form></Panel>
}
function CategoryRow({ c, first, last, act, onMove }: { c: Category; first: boolean; last: boolean; act: (fn: () => Promise<unknown>) => void; onMove: (by: -1 | 1) => void }) {
  const [name, setName] = useState(c.name)
  return <tr><td><TextInput aria-label={t('c.name')} maxLength={30} value={name} onChange={setName} /></td><td className="w-36"><Toggle on={!!c.is_active} label={t('c.active')} onChange={(on) => act(() => call('categories.save', { id: c.id, name: c.name, is_active: on }))} /></td>
    <td className="n"><Button disabled={!name.trim() || name === c.name} onClick={() => act(() => call('categories.save', { id: c.id, name, is_active: !!c.is_active }))}>{t('c.save')}</Button><Move first={first} last={last} onMove={onMove} /><Button tone="quiet" className="text-bad" onClick={() => void ask(t('tier.deleteAsk', { name: c.name }), t('c.delete')).then((ok) => { if (ok) act(() => call('categories.delete', { id: c.id })) })}>{t('c.delete')}</Button></td></tr>
}
