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

export async function userIdFromToken(token: string): Promise<string | null> {
  if (!token || token.length > 4096 || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null
  try {
    const { data, error } = await getAdminClient().auth.getUser(token)
    return error ? null : data.user?.id ?? null
  } catch {
    return null
  }
}
