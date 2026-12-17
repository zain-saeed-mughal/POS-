import { fmtDateTime } from '@shared/format'
import { useState } from 'react'
import { ask, Button, Empty, Notice, Page, Panel, Toggle, withOwnerPin } from '@/components/ui'
import { attempt, call, t, useData } from '@/lib/api'
import { toast, useApp } from '@/lib/store'

export function BackupPage() {
  const { settings } = useApp()
  const { data: s, reload } = useData('backup.status')
  const [busy, setBusy] = useState(false)
  const run = (fn: () => Promise<void>): void => { setBusy(true); void attempt(fn).finally(() => { setBusy(false); reload() }) }
  const restore = async (path: string): Promise<void> => {
    if (await ask(t('bak.restoreAsk', { file: path.split(/[\\/]/).pop() ?? path }), t('bak.restore'))) await withOwnerPin(async (ownerPin) => { await call('backup.restore', { path, ownerPin }) })
  }
  return <Page title={t('nav.backup')} actions={<Button tone="brand" disabled={busy} title={t('bak.nowHelp')} onClick={() => run(async () => { const { path } = await call('backup.now'); if (path) toast(t('bak.done', { path })) })}>{t('bak.now')}</Button>}>
    {s?.lastError && <Notice tone="bad">{t('err.backupFailed', { folder: s.lastError })}</Notice>}
    <Panel title={t('bak.folder')}><div className="flex items-center justify-between gap-4"><code className="font-sans text-lg break-all">{s?.folder}</code><Button disabled={busy} onClick={() => run(async () => useApp.setState({ settings: await call('backup.pickFolder') }))}>{t('bak.change')}</Button></div><p className="my-2 text-muted">{t('bak.tip')}</p>
      {settings && <Toggle on={settings.auto_backup} label={t('bak.auto')} onChange={(on) => void attempt(async () => useApp.setState({ settings: await call('settings.save', { auto_backup: on }) }))} />}
      <p className="mt-2 font-semibold">{s?.last ? t('bak.last', { time: fmtDateTime(s.last) }) : t('bak.never')}</p></Panel>
    <Panel title={t('bak.list')} actions={<Button onClick={() => void attempt(async () => { const { path } = await call('backup.pickFile'); if (path) await restore(path) })}>{t('bak.restoreFile')}</Button>}>{s?.files.length ? <table className="tbl"><tbody>{s.files.map((f) => <tr key={f.path}><td className="font-semibold">{f.name}</td><td>{fmtDateTime(f.modified)}</td><td className="n">{(f.size / 1024).toFixed(0)} KB</td><td className="n"><Button onClick={() => void restore(f.path)}>{t('bak.restore')}</Button></td></tr>)}</tbody></table> : <Empty />}</Panel></Page>
}
