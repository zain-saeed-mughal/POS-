import type { StringKey } from '@shared/i18n'
import { BarChart3, Clock, DatabaseBackup, History, LayoutDashboard, LogOut, Package, Receipt, ScrollText, Settings, ShoppingCart, Tags, Undo2, Users, Wallet, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { attempt, call, t } from '@/lib/api'
import { useApp } from '@/lib/store'
import { HelpOverlay } from './HelpOverlay'

const OWNER: [string, StringKey, LucideIcon][] = [
  ['/dashboard', 'nav.dashboard', LayoutDashboard], ['/sale', 'nav.sale', ShoppingCart], ['/shift', 'nav.shift', Clock], ['/history', 'nav.history', History], ['/returns', 'nav.returns', Undo2],
  ['/stock', 'nav.stock', Package], ['/tiers', 'nav.tiers', Tags], ['/expenses', 'nav.expenses', Wallet], ['/reports', 'nav.reports', BarChart3],
  ['/users', 'nav.users', Users], ['/backup', 'nav.backup', DatabaseBackup], ['/audit', 'nav.audit', ScrollText], ['/settings', 'nav.settings', Settings]
]
const CASHIER: typeof OWNER = [['/sale', 'nav.sale', ShoppingCart], ['/shift', 'nav.shift', Clock], ['/history', 'nav.myReceipts', Receipt], ['/returns', 'nav.returns', Undo2]]

export function Shell({ children }: { children: ReactNode }) {
  const { user, settings } = useApp()
  const { pathname } = useLocation()
  const go = useNavigate()
  const [help, setHelp] = useState(false)
  useEffect(() => {
    const key = (e: KeyboardEvent): void => { if (e.key === 'F1') { e.preventDefault(); setHelp((h) => !h) } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const slim = pathname === '/sale' // the sale screen needs the width
  const items = user?.role === 'owner' ? OWNER : settings?.cashier_expenses ? [...CASHIER, ['/expenses', 'nav.expenses', Wallet] as const] : CASHIER
  const row = `flex min-h-10 shrink-0 items-center gap-3 rounded-md font-semibold ${slim ? 'justify-center px-0' : 'px-3'}`
  return <div className="flex h-full">
    <nav className={`flex shrink-0 flex-col overflow-y-auto bg-[#10262b] p-2 text-white ${slim ? 'w-16' : 'w-60'}`}>
      {!slim && <div className="px-3 pt-1 pb-2"><div className="text-lg leading-tight font-bold break-words">{settings?.shop_name}</div><div className="text-[#b5cbca]">{user?.name}</div></div>}
      {items.map(([to, label, Icon]) => <NavLink key={to} to={to} title={t(label)} aria-label={t(label)} className={({ isActive }) => `${row} ${isActive ? 'bg-white text-ink' : 'text-[#dbe8e7] hover:bg-white/12'}`}><Icon className="size-5 shrink-0" />{!slim && t(label)}</NavLink>)}
      <div className="flex-1" />
      <button title={t('nav.logout')} aria-label={t('nav.logout')} className={`${row} text-[#dbe8e7] hover:bg-white/12`} onClick={() => void attempt(async () => {
        await call('auth.logout', { reason: 'logout' })
        useApp.setState({ user: null, lockedUser: null })
        go('/')
      })}><LogOut className="size-5 shrink-0" />{!slim && t('nav.logout')}</button>
    </nav>
    <main className="min-w-0 flex-1">{children}</main>
    {help && <HelpOverlay onClose={() => setHelp(false)} />}
  </div>
}
