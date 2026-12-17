import type { SaleDetail, SaleLineInput, Tier } from '@shared/types'
import { create } from 'zustand'
import { t } from './api'
import { toast, useApp } from './store'

export interface CartLine { key: string; tierId: number | null; categoryId: number | null; categoryName: string | null; label: string; price: number; qty: number }
export interface Cart {
  lines: CartLine[]
  /** The line touched last: what `*5` and Del act on. Highlighted in the cart. */
  lastKey: string | null
  discount: number; token?: string
  /** Subtotal the owner saw when approving; below it the approval no longer holds. */
  approvedFor: number
  heldId?: number
}
const EMPTY: Cart = { lines: [], lastKey: null, discount: 0, approvedFor: 0 }
const MAX_QTY = 999

/** One cart per user, so an auto-lock never mixes two cashiers' bills. Kept in memory only. */
const useCarts = create<{ carts: Record<number, Cart>; category: { id: number; name: string } | null }>(() => ({ carts: {}, category: null }))
const me = (): number => useApp.getState().user?.id ?? 0

export const useCart = (): Cart => { const id = useApp((s) => s.user?.id ?? 0); return useCarts((s) => s.carts[id] ?? EMPTY) }
export const useCategory = () => useCarts((s) => s.category)
export const setCategory = (category: { id: number; name: string } | null): void => useCarts.setState({ category })
export const getCart = (): Cart => useCarts.getState().carts[me()] ?? EMPTY
export const subtotalOf = (c: Cart): number => c.lines.reduce((s, l) => s + l.price * l.qty, 0)
export const toInput = (c: Cart): SaleLineInput[] => c.lines.map((l) => ({ tierId: l.tierId, categoryId: l.categoryId, qty: l.qty, unitPrice: l.price }))

function update(fn: (c: Cart) => Cart): void {
  let next = fn(getCart())
  if (next.discount && subtotalOf(next) < next.approvedFor) {
    next = { ...next, discount: 0, token: undefined, approvedFor: 0 }
    if (next.lines.length) toast(t('sale.discountGone'), 'warn')
  }
  useCarts.setState((s) => ({ carts: { ...s.carts, [me()]: next } }))
}
export const clearCart = (): void => update(() => EMPTY)

export function addTier(tier: Tier): void {
  const cat = useApp.getState().settings?.categories_enabled ? useCarts.getState().category : null
  const key = `${tier.id}|${cat?.id ?? ''}`
  update((c) => ({
    ...c, lastKey: key,
    lines: c.lines.some((l) => l.key === key) ? c.lines.map((l) => (l.key === key ? { ...l, qty: Math.min(MAX_QTY, l.qty + 1) } : l))
      : [...c.lines, { key, tierId: tier.id, categoryId: cat?.id ?? null, categoryName: cat?.name ?? null, label: tier.label, price: tier.price, qty: 1 }]
  }))
  const after = getCart().lines.filter((l) => l.tierId === tier.id).reduce((n, l) => n + l.qty, 0)
  if (after > tier.stock_qty) toast(t('sale.lowWarn', { tier: tier.label, left: tier.stock_qty }), 'warn')
}
let customNo = 1
export function addCustom(price: number): void {
  const cat = useApp.getState().settings?.categories_enabled ? useCarts.getState().category : null
  const key = `custom-${customNo++}`
  update((c) => ({ ...c, lastKey: key, lines: [...c.lines, { key, tierId: null, categoryId: cat?.id ?? null, categoryName: cat?.name ?? null, label: t('sale.customItem'), price, qty: 1 }] }))
}
export const setQty = (key: string, qty: number): void =>
  update((c) => ({ ...c, lastKey: key, lines: c.lines.map((l) => (l.key === key ? { ...l, qty: Math.min(MAX_QTY, Math.max(1, qty)) } : l)) }))
export const removeLine = (key: string): void => update((c) => {
  const lines = c.lines.filter((l) => l.key !== key)
  return lines.length ? { ...c, lines, lastKey: lines.at(-1)?.key ?? null } : { ...EMPTY, heldId: c.heldId }
})
export const setDiscount = (discount: number, token: string): void => update((c) => ({ ...c, discount, token, approvedFor: subtotalOf(c) }))

/** Takes new prices and names from the database, for example after the owner changed a tier. */
export const syncPrices = (tiers: Tier[]): void => {
  if (getCart().lines.length) update((c) => ({ ...c, lines: c.lines.map((l) => { const x = tiers.find((y) => y.id === l.tierId); return x ? { ...l, price: x.price, label: x.label } : l }) }))
}
export function loadHeld(s: SaleDetail): void {
  const lines = s.items.map((i): CartLine => ({
    key: i.tier_id === null ? `custom-${customNo++}` : `${i.tier_id}|${i.category_id ?? ''}`, tierId: i.tier_id, categoryId: i.category_id, categoryName: i.category_name,
    label: i.tier_id === null ? t('sale.customItem') : i.label, price: i.unit_price, qty: i.qty
  }))
  update(() => ({ lines, lastKey: lines.at(-1)?.key ?? null, discount: s.discount, approvedFor: s.subtotal, heldId: s.id }))
}
