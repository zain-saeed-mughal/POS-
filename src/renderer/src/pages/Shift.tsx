import { fmtDateTime, money } from '@shared/format'
import type { OpenShift, ShiftSummary } from '@shared/types'
import { useState } from 'react'
import { ask, Badge, Button, Empty, Field, Modal, NumInput, Page, Panel, TextInput } from '@/components/ui'
import { attempt, call, t, useData } from '@/lib/api'
import { toast, useApp } from '@/lib/store'

/** An empty box never opens a shift: a drawer with no cash must be typed as 0. */
export function OpenShiftForm({ onOpened, focus }: { onOpened: () => void; focus?: boolean }) {
  const [cash, setCash] = useState<number | null>(null)
  return <form className="w-full max-w-md space-y-4 rounded-xl border border-line bg-panel p-6" onSubmit={(e) => { e.preventDefault(); if (cash === null) return; void attempt(async () => { await call('shift.open', { openingCash: cash }); onOpened() }) }}>
    <div><h2 className="text-2xl font-bold">{t('shift.openTitle')}</h2><p className="text-muted">{t('shift.openHelp')}</p></div>
    <Field label={t('shift.opening')}><NumInput autoFocus={focus} value={cash} onChange={setCash} className="h-16! text-3xl! font-bold" /></Field>
    <Button type="submit" tone="brand" big className="w-full" disabled={cash === null}>{t('shift.open')}</Button></form>
}

export function Difference({ n }: { n: number }) {
  return n === 0 ? <Badge tone="good">{t('shift.exact')}</Badge> : <Badge tone={n < 0 ? 'bad' : 'warn'}>{t(n < 0 ? 'shift.short' : 'shift.excess', { amount: money(Math.abs(n)) })}</Badge>
}

/** Opening + cash sales − refunds − expenses, laid out the way it is added up. */
export function DrawerSum({ s }: { s: ShiftSummary }) {
  const rows: [string, number][] = [[t('shift.opening'), s.opening_cash], [`+ ${t('shift.cashSales')}`, s.cash_sales], [`− ${t('shift.refunds')}`, -s.cash_refunds], [`− ${t('shift.expenses')}`, -s.cash_expenses]]
  return <dl className="text-lg">{rows.map(([k, n]) => <div key={k} className="flex justify-between py-1"><dt>{k}</dt><dd>{money(n)}</dd></div>)}<div className="flex justify-between border-t-2 border-ink py-1 font-bold"><dt>{t('shift.expected')}</dt><dd>{money(s.expected_cash)}</dd></div></dl>
}

const printShift = (shiftId: number): void => void attempt(async () => { await call('print.shift', { shiftId }); toast(t('c.printed')) })

export function ShiftPage() {
  const { user } = useApp()
  const { data: mine, reload } = useData('shift.current')
  const { data: past, reload: reloadPast } = useData('shift.mine')
  const [closing, setClosing] = useState<OpenShift | null>(null)
  const [result, setResult] = useState<ShiftSummary | null>(null)
  const [others, setOthers] = useState(0) // bumps the owner's list after a close
  return <Page title={t('nav.shift')}>
    {mine ? <Panel><div className="flex flex-wrap items-center justify-between gap-4"><div><div className="text-xl font-bold">{t('shift.since', { time: fmtDateTime(mine.opened_at) })}</div><div className="text-muted">{t('shift.opening')}: {money(mine.opening_cash)}</div></div><Button big tone="brand" onClick={() => setClosing(mine)}>{t('shift.close')}</Button></div></Panel>
      : mine === null && <OpenShiftForm onOpened={reload} />}
    {user?.role === 'owner' && <OwnerOpen key={others} myId={user.id} onClose={setClosing} />}
    <Panel title={t('shift.past')}>{past?.length ? <table className="tbl"><thead><tr><th>{t('shift.opened')}</th><th>{t('shift.closedAt')}</th><th className="n">{t('shift.expected')}</th><th className="n">{t('shift.counted')}</th><th>{t('shift.difference')}</th><th /></tr></thead><tbody>{past.map((s) => <tr key={s.id}><td>{fmtDateTime(s.opened_at)}</td><td>{s.closed_at && fmtDateTime(s.closed_at)}</td><td className="n">{money(s.expected_cash)}</td><td className="n">{money(s.closing_cash_counted ?? 0)}</td><td><Difference n={s.difference ?? 0} /></td><td className="n"><Button onClick={() => printShift(s.id)}>{t('c.print')}</Button></td></tr>)}</tbody></table> : <Empty />}</Panel>
    {closing && <CloseShift shift={closing} onClose={() => setClosing(null)} onDone={(r) => { setClosing(null); setResult(r); reload(); reloadPast(); setOthers((n) => n + 1) }} />}
    {result && <Modal title={`${t('shift.closed')}: ${result.user_name}`} onClose={() => setResult(null)} footer={<><Button onClick={() => printShift(result.id)}>{t('shift.printSlip')}</Button><Button tone="brand" data-autofocus onClick={() => setResult(null)}>{t('c.close')}</Button></>}>
      <DrawerSum s={result} /><div className="flex justify-between py-1 text-lg font-bold"><span>{t('shift.counted')}</span><span>{money(result.closing_cash_counted ?? 0)}</span></div><div className="mt-3 text-center text-3xl"><Difference n={result.difference ?? 0} /></div></Modal>}
  </Page>
}

function OwnerOpen({ myId, onClose }: { myId: number; onClose: (s: OpenShift) => void }) {
  const { data } = useData('shift.listOpen')
  const rows = data?.filter((s) => s.user_id !== myId)
  if (!rows?.length) return null
  return <Panel title={t('shift.others')}><table className="tbl"><thead><tr><th>{t('hist.cashier')}</th><th>{t('shift.opened')}</th><th className="n">{t('shift.bills')}</th><th className="n">{t('rep.gross')}</th><th className="n">{t('shift.expected')}</th><th /></tr></thead><tbody>{rows.map((s) => <tr key={s.id}><td className="font-semibold">{s.user_name}</td><td>{fmtDateTime(s.opened_at)}</td><td className="n">{s.bills}</td><td className="n">{money(s.total_sales)}</td><td className="n">{money(s.expected_cash)}</td><td className="n"><Button onClick={() => onClose(s)}>{t('shift.close')}</Button></td></tr>)}</tbody></table></Panel>
}

function CloseShift({ shift, onClose, onDone }: { shift: OpenShift; onClose: () => void; onDone: (s: ShiftSummary) => void }) {
  const [counted, setCounted] = useState<number | null>(null)
  const [notes, setNotes] = useState('')
  const { data: held } = useData('sales.held')
  const submit = async (): Promise<void> => {
    if (counted === null || !(await ask(t('shift.confirmClose', { amount: money(counted) }), t('shift.close'), false))) return
    await attempt(async () => {
      const s = await call('shift.close', { shiftId: shift.id, counted, notes })
      onDone(s)
      await call('print.shift', { shiftId: s.id }).catch(() => toast(t('c.printFailed'), 'bad'))
    })
  }
  return <Modal title={t('shift.closeTitle', { name: shift.user_name })} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
    {!!held?.length && <p className="rounded-md bg-warn-soft px-3 py-2 font-semibold text-warn">{t('shift.heldLeft', { n: held.length })}</p>}
    <Field label={t('shift.counted')}><NumInput value={counted} onChange={setCounted} className="h-16! text-3xl! font-bold" /></Field><Field label={t('c.notes')}><TextInput maxLength={300} value={notes} onChange={setNotes} /></Field>
    <Button type="submit" tone="brand" big className="w-full" disabled={counted === null}>{t('shift.close')}</Button></form></Modal>
}
