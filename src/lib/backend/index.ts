import type { Backend } from './types.ts'
import { createLocalBackend } from './local.ts'

export type { Backend, BackendEvent } from './types.ts'
export { createLocalBackend } from './local.ts'

export function pickBackendMode(env: { url?: string; key?: string }): 'local' | 'supabase' {
  return env.url && env.key ? 'supabase' : 'local'
}

let cached: Backend | null = null

export function getBackend(): Backend {
  // TODO(D9): use pickBackendMode with import.meta.env
  if (!cached) cached = createLocalBackend()
  return cached
}
