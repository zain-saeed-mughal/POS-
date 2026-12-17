import type { StringKey } from '@shared/i18n'
import { addDays, karachiToday } from '@shared/format'
import type { Range } from '@shared/types'
import { useState } from 'react'
import { t } from '@/lib/api'

type Preset = 'today' | 'yesterday' | 'week' | 'month' | 'custom'
export function rangeOf(p: Exclude<Preset, 'custom'>): Range {
  const today = karachiToday()
  if (p === 'yesterday') { const y = addDays(today, -1); return { from: y, to: y } }
  if (p === 'week') { const day = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; return { from: addDays(today, -day), to: today } } // weeks start on Monday
  if (p === 'month') return { from: `${today.slice(0, 8)}01`, to: today }
  return { from: today, to: today }
}
const KEYS: Record<Preset, StringKey> = { today: 'r.today', yesterday: 'r.yesterday', week: 'r.week', month: 'r.month', custom: 'r.custom' }

export function RangePicker({ value, onChange, initial = 'today' }: { value: Range; onChange: (r: Range) => void; initial?: Preset }) {
  const [preset, setPreset] = useState<Preset>(initial)
  const set = (r: Range): void => { if (r.from && r.to) onChange(r.from > r.to ? { from: r.to, to: r.from } : r) }
  return <div className="flex flex-wrap items-center gap-2">
    <div className="flex rounded-md border border-[#8496a3] bg-panel p-0.5">{(Object.keys(KEYS) as Preset[]).map((p) => <button key={p} aria-pressed={p === preset} onClick={() => { setPreset(p); if (p !== 'custom') onChange(rangeOf(p)) }} className={`min-h-10 rounded px-3 font-semibold ${p === preset ? 'bg-brand text-white' : 'hover:bg-soft'}`}>{t(KEYS[p])}</button>)}</div>
    {preset === 'custom' && <><input aria-label={t('c.from')} type="date" className="field w-44!" value={value.from} onChange={(e) => set({ ...value, from: e.target.value })} /><input aria-label={t('c.to')} type="date" className="field w-44!" value={value.to} onChange={(e) => set({ ...value, to: e.target.value })} /></>}
  </div>
}
