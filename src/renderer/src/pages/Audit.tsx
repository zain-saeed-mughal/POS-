import { AUDIT_ACTIONS } from '@shared/constants'
import { fmtDateTime } from '@shared/format'
import type { AuditQuery, AuditRow } from '@shared/types'
import { useEffect, useState } from 'react'
import { RangePicker, rangeOf } from '@/components/Range'
import { Button, Empty, Page, Panel } from '@/components/ui'
import { attempt, call, t, useData } from '@/lib/api'

const words = (s: string): string => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const details = (json: string): string => Object.entries(JSON.parse(json) as Record<string, unknown>).map(([k, v]) => `${words(k)}: ${String(v)}`).join(', ')

export function AuditPage() {
  const { data: users } = useData('users.list')
  const [q, setQ] = useState<Omit<AuditQuery, 'offset'>>({ ...rangeOf('week'), action: '', userId: null })
  const [rows, setRows] = useState<AuditRow[]>([])
  const [total, setTotal] = useState(0)
  const load = (offset: number): void => void attempt(async () => { const p = await call('audit.list', { ...q, offset }); setRows((o) => (offset ? [...o, ...p.rows] : p.rows)); setTotal(p.total) })
  useEffect(() => load(0), [q]) // eslint-disable-line react-hooks/exhaustive-deps
  return <Page title={t('nav.audit')} actions={<RangePicker initial="week" value={q} onChange={(r) => setQ({ ...q, ...r })} />}><Panel>
    <div className="mb-3 flex gap-3"><select aria-label={t('aud.action')} className="field w-auto!" value={q.action} onChange={(e) => setQ({ ...q, action: e.target.value })}><option value="">{t('c.all')}</option>{AUDIT_ACTIONS.map((a) => <option key={a} value={a}>{words(a)}</option>)}</select><select aria-label={t('c.user')} className="field w-auto!" value={q.userId ?? ''} onChange={(e) => setQ({ ...q, userId: Number(e.target.value) || null })}><option value="">{t('c.all')}</option>{users?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
    {rows.length ? <table className="tbl"><thead><tr><th>{t('c.time')}</th><th>{t('c.user')}</th><th>{t('aud.action')}</th><th>{t('aud.details')}</th></tr></thead><tbody>{rows.map((a) => <tr key={a.id}><td className="whitespace-nowrap">{fmtDateTime(a.created_at)}</td><td>{a.user_name ?? '—'}</td><td className="font-semibold whitespace-nowrap">{words(a.action)}</td><td className="break-words select-text">{details(a.details_json)}</td></tr>)}</tbody></table> : <Empty />}
    {rows.length < total && <div className="mt-3 text-center"><Button onClick={() => load(rows.length)}>{t('c.more')}</Button></div>}</Panel></Page>
}
