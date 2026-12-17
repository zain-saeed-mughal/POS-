import type { LoginUser } from '@shared/types'
import { UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { refreshApp } from '@/App'
import { Button, PinPad } from '@/components/ui'
import { attempt, call, t } from '@/lib/api'
import { useApp } from '@/lib/store'

export function LoginPage() {
  const { state, lockedUser } = useApp()
  const [users, setUsers] = useState<LoginUser[]>([])
  const [chosen, setChosen] = useState<LoginUser | null>(null)
  useEffect(() => {
    void attempt(async () => {
      const list = await call('auth.users')
      setUsers(list)
      setChosen(list.find((u) => u.id === lockedUser) ?? (list.length === 1 ? list[0] : null))
    })
  }, [lockedUser])
  const signIn = async (pin: string): Promise<void> => {
    if (!chosen) return
    await call('auth.login', { userId: chosen.id, pin })
    useApp.setState({ lockedUser: null })
    await refreshApp()
  }
  return <div className="grid h-full grid-rows-[auto_1fr] overflow-auto">
    <header className="bg-[#10262b] px-8 py-5 text-2xl font-bold text-white">{state?.shopName}</header>
    <main className="grid place-items-center p-6">{chosen
      ? <div className="text-center"><h1 className="mb-1 text-2xl font-bold">{t('login.pin', { name: chosen.name })}</h1><p className="mb-4 min-h-6 text-muted">{lockedUser === chosen.id && t('login.locked')}</p>
          <PinPad key={chosen.id} label="PIN" onSubmit={signIn} />{users.length > 1 && <Button tone="quiet" className="mt-4" onClick={() => setChosen(null)}>{t('c.back')}</Button>}</div>
      : <div className="w-full max-w-4xl text-center"><h1 className="mb-6 text-2xl font-bold">{t('login.who')}</h1><div className="flex flex-wrap justify-center gap-4">{users.map((u) =>
          <button key={u.id} onClick={() => setChosen(u)} className="w-52 rounded-xl border-2 border-line bg-panel p-5 hover:border-brand hover:bg-soft"><UserRound className="mx-auto mb-2 size-12 text-brand" /><span className="block text-xl font-bold break-words">{u.name}</span><span className="text-muted">{t(u.role === 'owner' ? 'login.owner' : 'login.cashier')}</span></button>)}</div></div>}
    </main>
  </div>
}
