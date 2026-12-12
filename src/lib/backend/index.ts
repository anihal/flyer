import type { Backend } from './types.ts'
import { createLocalBackend } from './local.ts'
import { createSupabaseBackend } from './supabase.ts'

export type { Backend, BackendEvent } from './types.ts'
export { createLocalBackend } from './local.ts'

export function pickBackendMode(env: { url?: string; key?: string }): 'local' | 'supabase' {
  return env.url && env.key ? 'supabase' : 'local'
}

let cached: Backend | null = null

export function getBackend(): Backend {
  if (cached) return cached
  const url = import.meta.env?.VITE_SUPABASE_URL
  const key = import.meta.env?.VITE_SUPABASE_ANON_KEY
  cached = pickBackendMode({ url, key }) === 'supabase' ? createSupabaseBackend(url, key) : createLocalBackend()
  return cached
}
