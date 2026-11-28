import type { Api } from '@shared/api'
import { createMockApi } from './mockApi'

declare global {
  interface Window {
    api?: Api
  }
}

/**
 * Inside Electron the preload script provides window.api (backed by SQLite).
 * When the renderer is opened in a plain browser during development, fall back
 * to an in-browser mock so the UI can be previewed.
 */
export const api: Api =
  window.api ??
  (import.meta.env.DEV
    ? createMockApi()
    : (() => {
        throw new Error('window.api is missing')
      })())

/** Electron prefixes IPC errors with "Error invoking remote method …: Error: ". */
export function errorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  return raw.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '')
}
