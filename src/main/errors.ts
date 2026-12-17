import type { StringKey } from '@shared/i18n'

/** An expected, user-facing problem. The renderer translates `key` into the chosen language. */
export class AppError extends Error {
  constructor(readonly key: StringKey, readonly params?: Record<string, string | number>) {
    super(key)
  }
}
export const fail = (key: StringKey, params?: Record<string, string | number>): never => {
  throw new AppError(key, params)
}
