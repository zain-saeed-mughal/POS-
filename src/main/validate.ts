/** Input checks for everything that crosses the IPC boundary. Never trust the renderer. */
import { fail } from './errors'

export const MAX_MONEY = 100_000_000

export function int(x: unknown, min: number, max: number): number {
  if (typeof x !== 'number' || !Number.isInteger(x) || x < min || x > max) return fail('err.number', { min, max })
  return x
}
export const id = (x: unknown): number => int(x, 1, Number.MAX_SAFE_INTEGER)
export const amount = (x: unknown, min = 0): number => int(x, min, MAX_MONEY)

export function text(x: unknown, max = 200, required = false): string {
  if (typeof x !== 'string') return fail('err.text')
  const s = x.trim()
  if (required && !s) fail('err.required')
  if (s.length > max) fail('err.tooLong', { max })
  return s
}
export function bool(x: unknown): boolean {
  return typeof x === 'boolean' ? x : fail('err.text')
}
export function oneOf<T extends string | number>(x: unknown, list: readonly T[]): T {
  return list.includes(x as T) ? (x as T) : fail('err.text')
}
export function pin(x: unknown): string {
  return typeof x === 'string' && /^\d{4,6}$/.test(x) ? x : fail('err.pinFormat')
}
export function date(x: unknown): string {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return fail('err.date')
  const d = new Date(`${x}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x ? x : fail('err.date')
}
export function list<T>(x: unknown, min: number, max: number): T[] {
  return Array.isArray(x) && x.length >= min && x.length <= max ? (x as T[]) : fail('err.emptyList')
}
export function range(x: { from: string; to: string }): { from: string; to: string } {
  const r = { from: date(x?.from), to: date(x?.to) }
  return r.from > r.to ? fail('err.range') : r
}
