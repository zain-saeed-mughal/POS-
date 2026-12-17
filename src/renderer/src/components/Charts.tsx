/** Single-series charts: one hue, thin marks, a tooltip, and always a table or labels beside them. */
import { money } from '@shared/format'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const HUE = '#0b6b62'
const INK = '#4b5b68'
const GRID = '#dfe5e9'
const tick = { fill: INK, fontSize: 16 }
const short = (n: number): string => (Math.abs(n) >= 1000 ? `${Number((n / 1000).toFixed(1))}k` : String(n))
interface Props { data: { label: string; value: number }[]; name: string; height?: number }
const box = { borderRadius: 8, border: '1px solid #ccd5dc', color: '#14212b', fontSize: 16 }

export function Bars({ data, name, height = 280 }: Props) {
  return <div role="img" aria-label={name}><ResponsiveContainer width="100%" height={height}><BarChart data={data} margin={{ top: 8, right: 8, left: 8 }}><CartesianGrid vertical={false} stroke={GRID} /><XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: '#8496a3' }} interval="preserveStartEnd" /><YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={short} width={56} allowDecimals={false} />
    <Tooltip cursor={{ fill: '#e0eeec' }} contentStyle={box} itemStyle={{ color: '#14212b' }} formatter={(v) => [money(Number(v)), name]} /><Bar dataKey="value" fill={HUE} maxBarSize={44} radius={[4, 4, 0, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer></div>
}
export function Trend({ data, name, height = 260 }: Props) {
  return <div role="img" aria-label={name}><ResponsiveContainer width="100%" height={height}><LineChart data={data} margin={{ top: 8, right: 24, left: 8 }}><CartesianGrid vertical={false} stroke={GRID} /><XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: '#8496a3' }} padding={{ left: 16, right: 16 }} /><YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={short} width={56} allowDecimals={false} />
    <Tooltip cursor={{ stroke: '#8496a3' }} contentStyle={box} itemStyle={{ color: '#14212b' }} formatter={(v) => [money(Number(v)), name]} /><Line dataKey="value" stroke={HUE} strokeWidth={2} dot={{ r: 4, fill: HUE }} activeDot={{ r: 6 }} isAnimationActive={false} /></LineChart></ResponsiveContainer></div>
}
