import type { Flyer } from '../../../src/lib/types.ts'
import { normalizeEvent } from './normalize.ts'
import type { EventSource } from './sources/types.ts'

export type FlyerRow = Omit<Flyer, 'id' | 'created_by'>

export interface IngestDeps {
  sources: EventSource[]
  upsert(rows: FlyerRow[]): Promise<number>
  now: Date
  limit?: number
}

export interface IngestResult {
  fetched: number
  kept: number
  upserted: number
  errors: string[]
}

export async function runIngest({ sources, upsert, now, limit = 60 }: IngestDeps): Promise<IngestResult> {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError('Invalid source limit')
  const results = await Promise.allSettled(
    sources.map(async source => source.fetchEvents(now, limit)),
  )
  const errors: string[] = []
  const rows = new Map<string, FlyerRow>()
  let fetched = 0
  for (const [index, result] of results.entries()) {
    if (result.status === 'rejected') {
      // Upstream error messages can contain credentials or response bodies.
      errors.push(`${sources[index].name} failed`)
      continue
    }
    fetched += result.value.length
    for (const raw of result.value.slice(0, limit)) {
      const row = normalizeEvent(raw, now)
      if (row?.source_url && !rows.has(row.source_url)) rows.set(row.source_url, row)
    }
  }
  const upserted = rows.size ? await upsert([...rows.values()]) : 0
  return { fetched, kept: rows.size, upserted, errors }
}

export function expiryCutoffs(now: Date): { web: string; user: string } {
  const cutoff = new Date(now.getTime() - 7 * 86_400_000).toISOString()
  return { web: cutoff, user: cutoff }
}
