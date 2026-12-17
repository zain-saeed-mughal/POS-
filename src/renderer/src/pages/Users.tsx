import { fmtDate } from '@shared/format'
import type { Role, UserRow } from '@shared/types'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button, Field, Modal, Page, Panel, TextInput, Toggle } from '@/components/ui'
import { attempt, call, t, useData } from '@/lib/api'
import { toast } from '@/lib/store'

const PinInput = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <input className="field" type="password" inputMode="numeric" maxLength={6} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} />

export function UsersPage() {
  const users = useData('users.list')
  const [edit, setEdit] = useState<UserRow | 'new' | null>(null)
  const [pinFor, setPinFor] = useState<UserRow | null>(null)
  return <Page title={t('nav.users')} actions={<Button tone="brand" onClick={() => setEdit('new')}><Plus className="size-5" />{t('usr.add')}</Button>}>
    <Panel><table className="tbl"><thead><tr><th>{t('c.name')}</th><th>{t('setup.username')}</th><th>{t('usr.role')}</th><th>{t('c.status')}</th><th>{t('c.date')}</th><th /></tr></thead><tbody>{users.data?.map((u) => <tr key={u.id}><td className="text-lg font-semibold">{u.name}</td><td>{u.username}</td><td>{t(u.role === 'owner' ? 'login.owner' : 'login.cashier')}</td><td><Badge tone={u.is_active ? 'good' : 'plain'}>{t(u.is_active ? 'c.active' : 'c.inactive')}</Badge></td><td>{fmtDate(u.created_at)}</td><td className="n space-x-2"><Button onClick={() => setPinFor(u)}>{t('usr.resetPin')}</Button><Button onClick={() => setEdit(u)}>{t('c.edit')}</Button></td></tr>)}</tbody></table></Panel>
    {edit && <UserForm user={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); users.reload(); toast(t('c.saved')) }} />}
    {pinFor && <PinForm user={pinFor} onClose={() => setPinFor(null)} />}
  </Page>
}
function UserForm({ user, onClose, onSaved }: { user: UserRow | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(user?.name ?? '')
  const [username, setUsername] = useState(user?.username ?? '')
  const [role, setRole] = useState<Role>(user?.role ?? 'cashier')
  const [active, setActive] = useState(user ? !!user.is_active : true)
  const [pin, setPin] = useState('')
  return <Modal title={t(user ? 'usr.edit' : 'usr.add')} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void attempt(async () => { await call('users.save', { id: user?.id, name, username, role, is_active: active, pin: user ? undefined : pin }); onSaved() }) }}>
    <Field label={t('c.name')}><TextInput maxLength={40} value={name} onChange={setName} /></Field><Field label={t('setup.username')}><TextInput maxLength={30} value={username} onChange={setUsername} /></Field><Field label={t('usr.role')}><select className="field" value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="cashier">{t('login.cashier')}</option><option value="owner">{t('login.owner')}</option></select></Field>
    {user ? <Toggle on={active} onChange={setActive} label={t('c.active')} /> : <Field label={t('setup.pin')}><PinInput value={pin} onChange={setPin} /></Field>}<Button type="submit" tone="brand" big className="w-full" disabled={!name.trim() || !username.trim() || (!user && pin.length < 4)}>{t('c.save')}</Button></form></Modal>
}
function PinForm({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const [pin, setPin] = useState('')
  const [again, setAgain] = useState('')
  return <Modal title={`${t('usr.resetPin')}: ${user.name}`} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (pin !== again) return toast(t('setup.pinMismatch'), 'bad'); void attempt(async () => { await call('users.resetPin', { id: user.id, pin }); toast(t('usr.pinDone')); onClose() }) }}><Field label={t('usr.newPin')}><PinInput value={pin} onChange={setPin} /></Field><Field label={t('setup.pin2')}><PinInput value={again} onChange={setAgain} /></Field><Button type="submit" tone="brand" big className="w-full" disabled={pin.length < 4}>{t('c.save')}</Button></form></Modal>
}
