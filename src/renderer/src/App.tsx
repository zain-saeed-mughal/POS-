import { Component, useEffect, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Button, DialogHost, Toasts } from './components/ui'
import { Shell } from './components/Shell'
import { attempt, call, t } from './lib/api'
import { useApp } from './lib/store'
import { AuditPage } from './pages/Audit'
import { BackupPage } from './pages/Backup'
import { DashboardPage } from './pages/Dashboard'
import { ExpensesPage } from './pages/Expenses'
import { HistoryPage } from './pages/History'
import { LoginPage } from './pages/Login'
import { ReportsPage } from './pages/Reports'
import { ReturnsPage } from './pages/Returns'
import { SalePage } from './pages/Sale'
import { SettingsPage } from './pages/Settings'
import { SetupPage } from './pages/Setup'
import { ShiftPage } from './pages/Shift'
import { StockPage } from './pages/Stock'
import { TiersPage } from './pages/Tiers'
import { UsersPage } from './pages/Users'

export async function refreshApp(): Promise<void> {
  const state = await call('app.state')
  const settings = state.user ? await call('settings.get') : null
  useApp.setState({ state, user: state.user, settings, lang: state.language })
}

/** Locks the till after no keyboard or mouse activity for the time set in Settings. */
function useAutoLock(): void {
  const user = useApp((s) => s.user)
  const minutes = useApp((s) => s.settings?.auto_lock_minutes)
  useEffect(() => {
    if (!user || !minutes) return
    let last = Date.now()
    const touch = (): void => { last = Date.now() }
    const events = ['keydown', 'pointerdown', 'pointermove', 'wheel'] as const
    events.forEach((e) => window.addEventListener(e, touch, true))
    const timer = setInterval(() => {
      if (Date.now() - last < minutes * 60_000) return
      void attempt(() => call('auth.logout', { reason: 'lock' }))
      useApp.setState({ user: null, lockedUser: user.id })
    }, 2000)
    return () => { clearInterval(timer); events.forEach((e) => window.removeEventListener(e, touch, true)) }
  }, [user, minutes])
}

class Catch extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() {
    if (!this.state.broken) return this.props.children
    return <div className="grid h-full place-content-center gap-4 text-center"><p className="text-xl">{t('err.unexpected')}</p><Button tone="brand" big onClick={() => location.reload()}>OK</Button></div>
  }
}

export function App() {
  const { state, user, lang } = useApp()
  useEffect(() => { void attempt(refreshApp) }, [])
  useAutoLock()
  if (!state) return <p className="grid h-full place-items-center text-muted">{t('c.loading')}</p>
  return <Catch key={lang}>
    {state.needsSetup ? <SetupPage /> : !user ? <LoginPage /> : <>
      <Shell>
        <Routes>
          <Route path="/sale" element={<SalePage />} />
          <Route path="/shift" element={<ShiftPage />} />
          <Route path="/returns" element={<ReturnsPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/expenses" element={<ExpensesPage />} />
          {user.role === 'owner' && <>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/stock" element={<StockPage />} />
            <Route path="/tiers" element={<TiersPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/users" element={<UsersPage />} />
            <Route path="/backup" element={<BackupPage />} />
            <Route path="/audit" element={<AuditPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </>}
          <Route path="*" element={<Navigate to={user.role === 'owner' ? '/dashboard' : '/sale'} replace />} />
        </Routes>
      </Shell>
      <DialogHost />
    </>}
    <Toasts />
  </Catch>
}
