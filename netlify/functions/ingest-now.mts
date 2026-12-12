import { timingSafeEqual } from 'node:crypto'
import type { Config } from '@netlify/functions'
import ingestEvents from './ingest-events.mts'

export const config: Config = { path: '/api/ingest-now' }

export default async function ingestNow(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405, headers: { allow: 'POST' } })
  }
  const secret = process.env.INGEST_SECRET
  if (!secret?.trim()) return Response.json({ error: 'Ingest unavailable' }, { status: 500 })

  const expected = Buffer.from(secret)
  const supplied = Buffer.from(req.headers.get('x-ingest-secret') ?? '')
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return ingestEvents(req)
}
