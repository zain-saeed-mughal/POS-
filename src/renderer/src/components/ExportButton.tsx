import type { ExportInput } from '@shared/types'
import { FileSpreadsheet } from 'lucide-react'
import { attempt, call, t } from '@/lib/api'
import { toast } from '@/lib/store'
import { Button } from './ui'

export function ExportButton({ name, sheets }: { name: string; sheets: () => ExportInput['sheets'] | Promise<ExportInput['sheets']> }) {
  return <Button onClick={() => void attempt(async () => { if ((await call('reports.export', { filename: name, sheets: await sheets() })).path) toast(t('c.exported')) })}><FileSpreadsheet className="size-5" />{t('c.export')}</Button>
}
