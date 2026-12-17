import { hasKey, translate, type Params, type StringKey } from '@shared/i18n'
import type { Channel, In, Out } from '@shared/types'
import { useEffect, useState } from 'react'
import { toast, useApp } from './store'

export class ApiFail extends Error {
  constructor(readonly key: StringKey, readonly params?: Params) { super(key) }
}
/** Calls the main process; throws ApiFail with a translatable message when refused. */
export async function call<K extends Channel>(channel: K, ...input: In<K> extends void ? [] : [In<K>]): Promise<Out<K>> {
  const r = await window.pos.invoke(channel, input[0] as In<K>)
  if (r.ok) return r.data
  if (r.error.key === 'err.login' && useApp.getState().user) useApp.setState({ user: null })
  throw new ApiFail(r.error.key, r.error.params)
}

/** Reads the current language; the whole tree remounts when it changes. */
export const t = (key: StringKey, params?: Params): string => translate(useApp.getState().lang, key, params)
/** For values that came from the database, such as 'exp.' + category. */
export const tx = (key: string, fallback: string): string => (hasKey(key) ? t(key) : fallback)

export const errorText = (e: unknown): string => (e instanceof ApiFail ? t(e.key, e.params) : t('err.unexpected'))
export const showError = (e: unknown): void => toast(errorText(e), 'bad')

/** Runs an action, showing any problem as a red message. Returns undefined when it failed. */
export async function attempt<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try { return await fn() } catch (e) { showError(e); return undefined }
}

/** Loads data and reloads whenever the input changes. Late answers to old questions are ignored. */
export function useData<K extends Channel>(channel: K, ...input: In<K> extends void ? [] : [In<K>]): { data: Out<K> | undefined; reload: () => void } {
  const [data, setData] = useState<Out<K>>()
  const [tick, setTick] = useState(0)
  const key = JSON.stringify(input)
  useEffect(() => {
    let live = true
    call(channel, ...input).then((d) => { if (live) setData(d) }, (e) => { if (live) showError(e) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, key, tick])
  return { data, reload: () => setTick((n) => n + 1) }
}
