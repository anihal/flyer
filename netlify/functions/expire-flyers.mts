import type { Config } from '@netlify/functions'
import { expiryCutoffs } from './lib/jobs.ts'
import { adminRpc, getAdminClient } from './lib/supabaseAdmin.ts'

export const config: Config = { schedule: '*/15 * * * *' }

async function expire(source: 'web' | 'user', cutoff: string): Promise<number> {
  const { error, count } = await getAdminClient().from('flyers')
    .delete({ count: 'exact' }).eq('source', source).lt('ends_at', cutoff)
    .abortSignal(AbortSignal.timeout(8000))
  if (error || count === null || !Number.isSafeInteger(count) || count < 0) throw new Error('Flyer expiry failed')
  return count
}

export default async function expireFlyers(_req: Request): Promise<Response> {
  const cutoffs = expiryCutoffs(new Date())
  try {
    const deletedWeb = await expire('web', cutoffs.web)
    const deletedUser = await expire('user', cutoffs.user)
    // S6 seat holds. Before migration 0003 this is skipped and reported as null.
    const reap = await adminRpc()?.('reap_drop_holds', {})
    const releasedHolds = reap && !reap.error && typeof reap.data === 'number' ? reap.data : null
    const result = { deletedWeb, deletedUser, releasedHolds }
    console.log(JSON.stringify(result))
    return Response.json(result)
  } catch {
    // Never include raw database errors in the function logs.
    const failure = { error: 'Flyer expiry failed' }
    console.error(JSON.stringify(failure))
    return Response.json(failure, { status: 500 })
  }
}
