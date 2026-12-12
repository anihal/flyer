import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | undefined

export function getAdminClient(): SupabaseClient {
  if (client) return client

  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url) throw new Error('Missing SUPABASE_URL')
  if (!key) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY')

  client = createClient(url, key, { auth: { persistSession: false } })
  return client
}

// RPC access for S6 functions. Null when Supabase is not configured (local or keyless dev).
export function adminRpc(): ((fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string } | null }>) | null {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null
  const admin = getAdminClient()
  return async (fn, args) => {
    const { data, error } = await admin.rpc(fn, args).abortSignal(AbortSignal.timeout(8000))
    return { data, error: error ? { code: error.code } : null }
  }
}

export async function userIdFromToken(token: string): Promise<string | null> {
  if (!token || token.length > 4096 || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null
  try {
    const { data, error } = await getAdminClient().auth.getUser(token)
    return error ? null : data.user?.id ?? null
  } catch {
    return null
  }
}
