/// <reference lib="dom" />
import { rehearsalStart } from '../demoClock.ts'
import type { Backend } from './types.ts'
import { createLocalBackend, resetDemoNight, type DemoPersona } from './local.ts'
import { createSupabaseBackend } from './supabase.ts'

export type { Backend, BackendEvent } from './types.ts'
export { createLocalBackend } from './local.ts'

export function pickBackendMode(env: { url?: string; key?: string }): 'local' | 'supabase' {
  return env.url && env.key ? 'supabase' : 'local'
}

const PERSONA_KEY = 'flyer:demo:persona'

function demoPersona(): DemoPersona | undefined {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  let value = url.searchParams.get('demo')
  if (value === 'reset') {
    resetDemoNight()
    value = 'tony'
    url.searchParams.set('demo', value)
    window.history.replaceState(window.history.state, '', url)
  }
  try {
    if (value === 'off') sessionStorage.removeItem(PERSONA_KEY)
    if (value === 'tony' || value === 'dj') sessionStorage.setItem(PERSONA_KEY, value)
    if (!value) value = sessionStorage.getItem(PERSONA_KEY)
  } catch {
    // An explicit demo URL still works when session storage is blocked.
  }
  return value === 'tony' || value === 'dj' ? value : undefined
}

let cached: Backend | null = null

// Keep one Supabase client across login and logout. Never pass its token to rehearsal features.
export function selectSessionBackend(base: Backend, persona?: DemoPersona): Backend {
  if (!base.auth || !persona) return base
  return { ...createLocalBackend(rehearsalStart(new Date()), persona), auth: base.auth }
}

export function setSessionBackend(backend: Backend) {
  cached = backend
}

export function getBackend(): Backend {
  if (cached) return cached
  const persona = demoPersona()
  if (persona) {
    cached = createLocalBackend(rehearsalStart(new Date()), persona)
    return cached
  }
  const url = import.meta.env?.VITE_SUPABASE_URL
  const key = import.meta.env?.VITE_SUPABASE_ANON_KEY
  cached = pickBackendMode({ url, key }) === 'supabase' ? createSupabaseBackend(url, key) : createLocalBackend()
  return cached
}
