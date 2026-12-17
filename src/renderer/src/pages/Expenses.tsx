import { EXPENSE_CATEGORIES } from '@shared/constants'
import { fmtDate, karachiToday, money } from '@shared/format'
import { useState } from 'react'
import { ExportButton } from '@/components/ExportButton'
import { RangePicker, rangeOf } from '@/components/Range'
import { ask, Button, Empty, Field, NumInput, Page, Panel, TextInput, Toggle } from '@/components/ui'
import { attempt, call, t, tx, useData } from '@/lib/api'
import { toast, useApp } from '@/lib/store'

export function ExpensesPage() {
  const owner = useApp((s) => s.user?.role === 'owner')
  const [range, setRange] = useState(rangeOf('month'))
  const list = useData('expenses.list', range)
  const [category, setCategory] = useState<string>('Tea/Food')
  const [amount, setAmount] = useState<number | null>(null)
  const [date, setDate] = useState(karachiToday())
  const [notes, setNotes] = useState('')
  const [drawer, setDrawer] = useState(!owner)
  const rows = list.data ?? []
  const add = (): void => void attempt(async () => {
    await call('expenses.add', { category, amount: amount ?? 0, notes, expenseDate: date, fromDrawer: drawer })
    toast(t('c.saved')); setAmount(null); setNotes(''); list.reload()
  })
  return <Page title={t('nav.expenses')} actions={<><RangePicker initial="month" value={range} onChange={setRange} />{owner && <ExportButton name={`Expenses ${range.from} to ${range.to}`} sheets={() => [{ name: 'Expenses', rows: [['Date', 'Category', 'Amount', 'From drawer', 'Notes', 'User'], ...rows.map((e) => [fmtDate(e.expense_date), e.category, e.amount, e.from_drawer ? 'Yes' : 'No', e.notes, e.user_name])] }]} />}</>}>
    <Panel title={t('exp.add')}><form className="space-y-3" onSubmit={(e) => { e.preventDefault(); add() }}><div className="grid grid-cols-[1fr_1fr_auto_2fr_auto] items-end gap-4"><Field label={t('c.category')}><select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{tx(`exp.${c}`, c)}</option>)}</select></Field><Field label={t('c.amount')}><NumInput value={amount} onChange={setAmount} /></Field>
      <Field label={t('c.date')}><input type="date" required disabled={!owner} max={karachiToday()} className="field" value={date} onChange={(e) => setDate(e.target.value)} /></Field><Field label={t('c.notes')}><TextInput maxLength={200} value={notes} onChange={setNotes} /></Field><Button type="submit" tone="brand" className="min-h-12" disabled={!amount}>{t('c.add')}</Button></div>
      {owner && <Toggle on={drawer} onChange={setDrawer} label={t('exp.drawer')} help={t('exp.drawerHelp')} />}</form></Panel>
    <Panel>{rows.length ? <table className="tbl"><thead><tr><th>{t('c.date')}</th><th>{t('c.category')}</th><th>{t('c.notes')}</th><th>{t('exp.drawer')}</th><th>{t('c.user')}</th><th className="n">{t('c.amount')}</th>{owner && <th />}</tr></thead><tbody>{rows.map((e) => <tr key={e.id}><td className="whitespace-nowrap">{fmtDate(e.expense_date)}</td><td className="font-semibold">{tx(`exp.${e.category}`, e.category)}</td><td>{e.notes}</td><td>{t(e.from_drawer ? 'c.yes' : 'c.no')}</td><td>{e.user_name}</td><td className="n font-semibold">{money(e.amount)}</td>
      {owner && <td className="n"><Button tone="quiet" className="text-bad" onClick={() => void ask(t('exp.deleteAsk', { amount: money(e.amount) }), t('c.delete')).then((ok) => { if (ok) void attempt(async () => { await call('expenses.delete', { id: e.id }); list.reload() }) })}>{t('c.delete')}</Button></td>}</tr>)}</tbody><tfoot><tr className="text-lg font-bold"><td colSpan={5}>{t('c.total')}</td><td className="n">{money(rows.reduce((n, e) => n + e.amount, 0))}</td>{owner && <td />}</tr></tfoot></table> : <Empty />}</Panel></Page>
}
