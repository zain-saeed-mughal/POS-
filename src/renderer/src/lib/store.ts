import type { AppState, Lang, SessionUser, Settings } from '@shared/types'
import { create } from 'zustand'

export interface Toast { id: number; text: string; kind: 'good' | 'bad' | 'warn'; action?: { label: string; run: () => void } }
interface AppStore {
  state: AppState | null; user: SessionUser | null; settings: Settings | null; lang: Lang
  /** Set by auto-lock so the login screen goes straight to that user's PIN. */
  lockedUser: number | null
  toasts: Toast[]
}
export const useApp = create<AppStore>(() => ({ state: null, user: null, settings: null, lang: 'en', lockedUser: null, toasts: [] }))

let nextToast = 1
export function toast(text: string, kind: Toast['kind'] = 'good', action?: Toast['action']): void {
  const id = nextToast++
  useApp.setState((s) => ({ toasts: [...s.toasts.filter((x) => x.text !== text).slice(-2), { id, text, kind, action }] }))
  setTimeout(() => dropToast(id), kind === 'good' ? 3500 : 8000)
}
export const dropToast = (id: number): void => useApp.setState((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }))
