import type { StringKey } from '@shared/i18n'
import { t } from '@/lib/api'
import { Modal } from './ui'

const KEYS: [string, StringKey][] = [
  ['1 – 9', 'help.tiers'], ['* 5', 'help.qty'], ['+', 'help.custom'], ['F2', 'help.cash'], ['F3', 'help.wallet'], ['F4', 'help.card'], ['F5', 'help.split'],
  ['F6', 'help.hold'], ['F7', 'help.recall'], ['F8', 'help.discount'], ['Del', 'help.del'], ['Esc', 'help.esc'], ['Enter', 'help.enter'], ['F1', 'help.f1']
]
export function HelpOverlay({ onClose }: { onClose: () => void }) {
  return <Modal title={t('help.title')} onClose={onClose} wide><dl className="grid grid-cols-2 gap-x-8 gap-y-2">{KEYS.map(([k, label]) =>
    <div key={k} className="flex items-center gap-4 border-b border-line py-1.5"><dt className="w-20 shrink-0"><kbd className="rounded border border-[#8496a3] bg-page px-2 py-1 font-sans font-bold whitespace-nowrap">{k}</kbd></dt><dd>{t(label)}</dd></div>)}</dl></Modal>
}
