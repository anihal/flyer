import type { CrawlStop } from '../../src/lib/types.ts'
import type { Config } from '@netlify/functions'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildPersistentDemo } from '../../scripts/demoWindow.ts'
import { getAdminClient } from './lib/supabaseAdmin.ts'

export const config: Config = { schedule: '0 5 * * *' }

// An updated flyer will no longer match the expiry query. Retry its idempotent ETA write here.
async function updateEta(client: SupabaseClient, stop: CrawlStop, signal: AbortSignal) {
  for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
    const { error } = await client.from('crawl_stops').update({ eta: stop.eta })
      .eq('crawl_id', stop.crawl_id).eq('position', stop.position).eq('flyer_id', stop.flyer_id).abortSignal(signal)
    if (!error) return
  }
  throw new Error('Demo stop update failed')
}

export async function renewExpired(client: SupabaseClient, now: Date) {
  const { data, active } = buildPersistentDemo(now)
  const cutoff = now.toISOString()
  const signal = AbortSignal.timeout(25_000)
  const expired = await client.from('flyers').select('id')
    .in('id', active.map(f => f.id)).lte('ends_at', cutoff).abortSignal(signal)
  if (expired.error) throw new Error('Demo lookup failed')
  const ids = new Set(expired.data.map(f => f.id))
  const pending = active.filter(f => ids.has(f.id))
  let renewed = 0

  for (let i = 0; i < pending.length; i += 10) {
    await Promise.all(pending.slice(i, i + 10).map(async flyer => {
      const { id, starts_at, ends_at, source, created_by } = flyer
      // Recheck expiry at write time in case a concurrent run already renewed this row.
      const update = client.from('flyers').update({ starts_at, ends_at })
        .eq('id', id).eq('source', source).lte('ends_at', cutoff)
      const owned = created_by ? update.eq('created_by', created_by) : update.is('created_by', null)
      const result = await owned.select('id').abortSignal(signal)
      if (result.error) throw new Error('Demo update failed')
      if (!result.data.length) return
      renewed++
      for (const stop of data.crawlStops.filter(s => s.flyer_id === id)) {
        await updateEta(client, stop, signal)
      }
    }))
  }
  return renewed
}

export default async function renewDemo() {
  try {
    const renewed = await renewExpired(getAdminClient(), new Date())
    console.log(JSON.stringify({ renewed }))
    return Response.json({ renewed })
  } catch {
    console.error('Demo renewal failed')
    return Response.json({ error: 'Demo renewal failed' }, { status: 500 })
  }
}
