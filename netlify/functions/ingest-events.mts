import type { Config } from '@netlify/functions'
import { runIngest } from './lib/jobs.ts'
import { getEventSources } from './lib/sources/index.ts'
import { getAdminClient } from './lib/supabaseAdmin.ts'

export const config: Config = { schedule: '@hourly' }

export default async function ingestEvents(_req: Request): Promise<Response> {
  try {
    const result = await runIngest({
      sources: getEventSources(),
      now: new Date(),
      async upsert(rows) {
        const { error, count } = await getAdminClient().from('flyers')
          .upsert(rows, { onConflict: 'source_url', count: 'exact' })
          .abortSignal(AbortSignal.timeout(8000))
        if (error || count === null || !Number.isSafeInteger(count) || count < 0) throw new Error('Flyer upsert failed')
        return count
      },
    })
    console.log(JSON.stringify(result))
    return Response.json(result)
  } catch {
    // Keep database details and upstream responses out of logs and the manual endpoint.
    const failure = { error: 'Event ingestion failed' }
    console.error(JSON.stringify(failure))
    return Response.json(failure, { status: 500 })
  }
}
