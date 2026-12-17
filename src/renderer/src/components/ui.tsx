/** Shared building blocks. Everything is at least 16px text and 44px tall to tap. */
import { money } from '@shared/format'
import { AlertTriangle, CheckCircle2, Delete, X, XCircle } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { create } from 'zustand'
import { errorText, t } from '@/lib/api'
import { dropToast, useApp } from '@/lib/store'

type Tone = 'brand' | 'plain' | 'good' | 'bad' | 'quiet'
const TONES: Record<Tone, string> = {
  brand: 'bg-brand text-white hover:bg-brand-dark', good: 'bg-good text-white hover:bg-[#0e5226]', bad: 'bg-bad text-white hover:bg-[#8c1113]',
  plain: 'bg-panel text-ink border border-[#8496a3] hover:bg-soft', quiet: 'text-ink hover:bg-soft'
}
export function Button({ tone = 'plain', big, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; big?: boolean }) {
  return <button type="button" {...p} className={`inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-colors active:translate-y-px disabled:opacity-45 disabled:pointer-events-none ${big ? 'min-h-14 px-6 text-xl' : 'min-h-11 px-4'} ${TONES[tone]} ${className}`} />
}

export function Field({ label, help, children, className = '' }: { label: string; help?: string; children: ReactNode; className?: string }) {
  return <label className={`block ${className}`}><span className="mb-1 block font-semibold">{label}</span>{children}{help && <span className="mt-1 block text-muted">{help}</span>}</label>
}
export function TextInput({ value, onChange, ...p }: { value: string; onChange: (v: string) => void; placeholder?: string; maxLength?: number; autoFocus?: boolean; className?: string; 'aria-label'?: string }) {
  return <input {...p} type="text" value={value} onChange={(e) => onChange(e.target.value)} className={`field ${p.className ?? ''}`} />
}
/** Whole numbers only. null = empty. */
export function NumInput({ value, onChange, signed, className = '', ...p }: { value: number | null; onChange: (v: number | null) => void; signed?: boolean; placeholder?: string; autoFocus?: boolean; className?: string; 'aria-label'?: string }) {
  const [minus, setMinus] = useState(false)
  return <input {...p} type="text" inputMode="numeric" value={value === null ? (minus ? '-' : '') : String(value)} className={`field text-right ${className}`}
    onFocus={(e) => e.target.select()}
    onChange={(e) => {
      const raw = e.target.value
      const neg = !!signed && raw.trim().startsWith('-')
      const digits = raw.replace(/\D/g, '').slice(0, 8)
      setMinus(neg)
      onChange(digits ? (neg ? -1 : 1) * Number(digits) : null)
    }} />
}
export function Toggle({ on, onChange, label, help }: { on: boolean; onChange: (v: boolean) => void; label: string; help?: string }) {
  return <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="size-6 shrink-0 accent-brand" /><span><span className="font-semibold">{label}</span>{help && <span className="block text-muted">{help}</span>}</span></label>
}

export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return <div className="flex h-full flex-col"><header className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-4"><h1 className="text-2xl font-bold">{title}</h1><div className="flex flex-wrap items-center gap-2">{actions}</div></header><div className="min-h-0 flex-1 space-y-4 overflow-auto px-6 pb-6">{children}</div></div>
}
export function Panel({ title, actions, children, className = '' }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`rounded-lg border border-line bg-panel p-4 ${className}`}>{(title || actions) && <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">{title}</h2>{actions}</div>}{children}</section>
}
export function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'bad' | 'good' }) {
  return <div className="rounded-lg border border-line bg-panel px-4 py-3"><div className="text-muted">{label}</div><div className={`text-3xl font-bold ${tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : ''}`}>{value}</div>{note && <div className="text-muted">{note}</div>}</div>
}
export function Badge({ tone, children }: { tone: 'good' | 'bad' | 'warn' | 'plain'; children: ReactNode }) {
  const c = { good: 'bg-good-soft text-good', bad: 'bg-bad-soft text-bad', warn: 'bg-warn-soft text-warn', plain: 'bg-page text-muted' }[tone]
  return <span className={`inline-block rounded px-2 font-semibold whitespace-nowrap ${c}`}>{children}</span>
}
export const Empty = ({ text }: { text?: string }) => <p className="py-8 text-center text-muted">{text ?? t('c.none')}</p>
export const Notice = ({ children, tone = 'warn' }: { children: ReactNode; tone?: 'warn' | 'bad' }) =>
  <div className={`flex items-start gap-3 rounded-lg px-4 py-3 ${tone === 'bad' ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn'}`}><AlertTriangle className="mt-0.5 size-5 shrink-0" /><div>{children}</div></div>

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
  return <div role="tablist" className="flex flex-wrap gap-1 border-b-2 border-line">{tabs.map((x) => <button key={x.id} role="tab" aria-selected={x.id === value} onClick={() => onChange(x.id)}
    className={`-mb-0.5 min-h-11 border-b-4 px-4 font-semibold ${x.id === value ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'}`}>{x.label}</button>)}</div>
}

// ---------------------------------------------------------------- windows
const stack: string[] = []
/** Sale-screen shortcuts are off while any window is open. */
export const windowOpen = (): boolean => stack.length > 0

export function Modal({ title, onClose, children, wide, footer }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    stack.push(id)
    const before = document.activeElement as HTMLElement | null
    const first = box.current?.querySelector<HTMLElement>('[data-autofocus], input:not([type=checkbox]):not([type=radio]), select')
    ;(first ?? box.current)?.focus()
    const key = (e: KeyboardEvent): void => {
      if (stack.at(-1) !== id) return
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close.current() }
      if (e.key === 'Tab') {
        const all = [...(box.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, textarea') ?? [])].filter((x) => x.tabIndex >= 0)
        const edge = e.shiftKey ? all[0] : all.at(-1)
        if (all.length && (document.activeElement === edge || !box.current?.contains(document.activeElement))) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0])?.focus() }
      }
    }
    // Nothing behind an open window may hold the keyboard, or Enter would act on the page underneath.
    const keep = (e: FocusEvent): void => { if (stack.at(-1) === id && !box.current?.contains(e.target as Node)) (first ?? box.current)?.focus() }
    window.addEventListener('keydown', key, true)
    document.addEventListener('focusin', keep)
    return () => { window.removeEventListener('keydown', key, true); document.removeEventListener('focusin', keep); stack.splice(stack.indexOf(id), 1); before?.focus?.() }
  }, [id])
  return <div className="fixed inset-0 z-40 grid place-items-center bg-[#0c1820]/55 p-4">
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`rise flex max-h-full w-full flex-col rounded-xl bg-panel shadow-2xl outline-none ${wide ? 'max-w-4xl' : 'max-w-lg'}`}>
      <header className="flex items-center justify-between border-b border-line py-3 pr-3 pl-5"><h2 className="text-xl font-bold">{title}</h2><Button tone="quiet" tabIndex={-1} className="px-3" aria-label={t('c.close')} onClick={onClose}><X /></Button></header>
      <div className="min-h-0 overflow-auto p-5">{children}</div>
      {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line p-4">{footer}</footer>}
    </div>
  </div>
}

// ---------------------------------------------------------------- PIN pad
/** On-screen numpad; the keyboard works too. Shows the error and clears the PIN when onSubmit throws. */
export function PinPad({ onSubmit, label }: { onSubmit: (pin: string) => Promise<void>; label: string }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const press = (k: string): void => {
    if (busy) return
    if (k === 'ok') {
      if (pin.length < 4) return setError(t('err.pinFormat'))
      setBusy(true)
      void onSubmit(pin).catch((e: unknown) => { setError(errorText(e)); setPin(''); setBusy(false) })
      return
    }
    setError('')
    setPin((p) => (k === 'del' ? p.slice(0, -1) : (p + k).slice(0, 6)))
  }
  const latest = useRef(press)
  latest.current = press
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      const k = /^\d$/.test(e.key) ? e.key : e.key === 'Backspace' ? 'del' : e.key === 'Enter' ? 'ok' : null
      if (k) { e.preventDefault(); e.stopPropagation(); latest.current(k) }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])
  const b = 'h-16 rounded-md border border-line bg-page text-2xl font-bold hover:bg-soft active:translate-y-px'
  return <div className="mx-auto w-72">
    <div className="mb-3 flex h-14 items-center justify-center gap-3 rounded-md border border-[#8496a3] bg-white" role="status" aria-label={`${label}: ${pin.length}`}>
      {pin ? [...pin].map((_, i) => <span key={i} className="size-4 rounded-full bg-ink" />) : <span className="text-muted">{label}</span>}</div>
    <div className="mb-2 min-h-12 text-center font-semibold text-bad" role="alert">{error}</div>
    <div className="grid grid-cols-3 gap-2">{['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => <button key={n} tabIndex={-1} className={b} onClick={() => press(n)}>{n}</button>)}
      <button tabIndex={-1} aria-label="Backspace" className={`${b} grid place-items-center`} onClick={() => press('del')}><Delete /></button>
      <button tabIndex={-1} className={b} onClick={() => press('0')}>0</button>
      <button tabIndex={-1} disabled={busy} className="h-16 rounded-md bg-brand text-xl font-bold text-white hover:bg-brand-dark disabled:opacity-50" onClick={() => press('ok')}>OK</button></div>
  </div>
}

// ---------------------------------------------------------------- confirm / owner PIN, callable from anywhere
type Dialog = { kind: 'ask'; text: string; yes: string; danger: boolean; done: (ok: boolean) => void }
  | { kind: 'pin'; run: (pin: string) => Promise<void>; done: (ok: boolean) => void }
const useDialog = create<{ open: Dialog | null }>(() => ({ open: null }))

export const ask = (text: string, yes: string = t('c.yes'), danger = true): Promise<boolean> =>
  new Promise((done) => useDialog.setState({ open: { kind: 'ask', text, yes, danger, done } }))
/** Asks for the owner's PIN and runs the action with it; a wrong PIN can be tried again. False = cancelled. */
export const withOwnerPin = (run: (pin: string) => Promise<void>): Promise<boolean> =>
  new Promise((done) => useDialog.setState({ open: { kind: 'pin', run, done } }))

export function DialogHost() {
  const d = useDialog((s) => s.open)
  // Leaving the page (auto-lock) must not leave an old question behind.
  useEffect(() => () => { useDialog.getState().open?.done(false); useDialog.setState({ open: null }) }, [])
  if (!d) return null
  const end = (ok: boolean): void => { useDialog.setState({ open: null }); d.done(ok) }
  if (d.kind === 'pin') return <Modal title={t('pin.title')} onClose={() => end(false)}><p className="mb-4 text-center text-muted">{t('pin.help')}</p><PinPad label="PIN" onSubmit={async (p) => { await d.run(p); end(true) }} /></Modal>
  return <Modal title={d.yes} onClose={() => end(false)} footer={<><Button onClick={() => end(false)}>{t('c.cancel')}</Button><Button data-autofocus tone={d.danger ? 'bad' : 'brand'} onClick={() => end(true)}>{d.yes}</Button></>}><p className="text-lg">{d.text}</p></Modal>
}

export function Toasts() {
  const list = useApp((s) => s.toasts)
  const look = { good: ['bg-good', CheckCircle2], bad: ['bg-bad', XCircle], warn: ['bg-warn', AlertTriangle] } as const
  return <div className="pointer-events-none fixed top-3 left-1/2 z-50 flex w-max max-w-[min(90vw,44rem)] -translate-x-1/2 flex-col items-center gap-2" aria-live="polite">{list.map((x) => {
    const [bg, Icon] = look[x.kind]
    return <div key={x.id} className={`rise flex ${x.kind === 'good' ? '' : 'pointer-events-auto'} items-center gap-3 rounded-lg px-4 py-3 font-semibold text-white shadow-lg ${bg}`}><Icon className="size-6 shrink-0" /><span>{x.text}</span>
      {x.action && <button className="min-h-9 rounded bg-white px-3 whitespace-nowrap text-ink" onClick={() => { dropToast(x.id); x.action?.run() }}>{x.action.label}</button>}
      {x.kind !== 'good' && <button aria-label={t('c.close')} className="p-1" onClick={() => dropToast(x.id)}><X className="size-5" /></button>}</div>
  })}</div>
}
export const Money = ({ n, className = '' }: { n: number; className?: string }) => <span className={`whitespace-nowrap ${className}`}>{money(n)}</span>
