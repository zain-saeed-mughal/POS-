/** Money and date helpers. All stored times are Asia/Karachi wall-clock text (UTC+5, no DST). */
const KARACHI_OFFSET_MS = 5 * 60 * 60 * 1000

export const money = (n: number): string => `${n < 0 ? '-' : ''}Rs ${Math.abs(Math.round(n)).toLocaleString('en-US')}`

/** 'YYYY-MM-DD HH:MM:SS' in Karachi, whatever time zone the PC is set to. */
export const karachiStamp = (d: Date = new Date()): string =>
  new Date(d.getTime() + KARACHI_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ')

export const karachiToday = (): string => karachiStamp().slice(0, 10)

/** Adds days to a 'YYYY-MM-DD' date. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000)

/** 'YYYY-MM-DD…' → 'DD-MM-YYYY' */
export const fmtDate = (s: string): string => `${s.slice(8, 10)}-${s.slice(5, 7)}-${s.slice(0, 4)}`
/** 'YYYY-MM-DD HH:MM:SS' → '3:05 PM' */
export function fmtTime(s: string): string {
  const h = Number(s.slice(11, 13))
  return `${h % 12 || 12}:${s.slice(14, 16)} ${h < 12 ? 'AM' : 'PM'}`
}
export const fmtDateTime = (s: string): string => `${fmtDate(s)} ${fmtTime(s)}`
export const fmtHour = (h: number): string => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
