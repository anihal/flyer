import { geocode, nyLocalToUtcIso, utcToNyLocal } from './nycPermits.ts'
import type { EventSource, RawEvent } from './types.ts'

const SOURCE = 'string'
const MAX_FETCHES = 12
const topics = ['live music', 'comedy shows', 'pop-up events']
const jsonSchema = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Name of one NYC event on this page' },
    startsAt: {
      type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}',
      description: 'Start of one specific event in ISO 8601 with seconds, NYC local time. Never return a URL.',
    },
    endsAt: { type: ['string', 'null'], description: 'Event end in ISO 8601 with seconds, NYC local time if listed' },
    address: { type: ['string', 'null'], description: 'Street address including borough' },
    lat: { type: ['number', 'null'], description: 'Latitude if given, otherwise null' },
    lng: { type: ['number', 'null'], description: 'Longitude if given, otherwise null' },
  },
  required: ['title', 'startsAt'],
}

function timestamp(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 64) return null
  const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d)(:\d\d(?:\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)?$/.exec(value)
  if (!match) return null
  try {
    if (match[3]) return new Date(value).toISOString()
    return nyLocalToUtcIso(match[1] + (match[2] ?? ':00'))
  } catch (error) {
    if (error instanceof RangeError) return null
    throw error
  }
}

async function eventFromPage(
  page: Record<string, unknown>, url: string, fetchFn: typeof fetch, budget: AbortSignal,
): Promise<RawEvent | null> {
  const title = typeof page.title === 'string' ? page.title.slice(0, 4000).trim() : ''
  const startsAt = timestamp(page.startsAt)
  const endsAt = timestamp(page.endsAt)
  if (page.extracted === false || !title || !startsAt || (page.endsAt != null && !endsAt)) return null
  const address = typeof page.address === 'string' ? page.address.slice(0, 500).trim() : null
  const { lat, lng } = page
  const located = typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)
  const coords = located ? { lat, lng } : address ? await geocode(address, null, fetchFn, budget) : null
  return {
    sourceName: SOURCE, externalId: url, url, title, startsAt, endsAt, address,
    lat: coords?.lat ?? null, lng: coords?.lng ?? null,
    categoryHint: null, imageUrl: null, description: null,
  }
}

function webUrl(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 2048 && /^https?:\/\//i.test(value) && URL.canParse(value)
}

export function createStringSource(apiUrl: string, apiKey: string, fetchFn: typeof fetch = fetch): EventSource {
  const base = apiUrl.replace(/\/$/, '')
  const headers = { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }

  async function post(endpoint: 'search' | 'fetch', body: object, budget: AbortSignal) {
    const signal = AbortSignal.any([AbortSignal.timeout(8000), budget])
    try {
      const response = await fetchFn(`${base}/v1/${endpoint}`, {
        method: 'POST', headers, body: JSON.stringify(body), signal,
      })
      if (!response.ok) {
        // One blocked, missing or unreachable page should not discard other events.
        if (endpoint === 'fetch' && [403, 404, 502, 504].includes(response.status)) return null
        throw new Error(`${SOURCE}: HTTP ${response.status}`)
      }
      const data = await response.json()
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('string: invalid response')
      return { data: data as Record<string, unknown>, finalUrl: response.headers.get('x-final-url') }
    } catch (error) {
      // Preserve earlier results if a page or the source runs out of time.
      if (signal.aborted) return null
      if (error instanceof SyntaxError) throw new Error('string: invalid JSON')
      throw error
    }
  }

  return {
    name: SOURCE,
    async fetchEvents(now, limit) {
      if (!Number.isSafeInteger(limit) || limit <= 0) return []
      const budget = AbortSignal.timeout(20_000)
      const date = utcToNyLocal(now).slice(0, 10)
      const seen = new Set<string>()
      const events: RawEvent[] = []
      for (const topic of topics) {
        if (budget.aborted || events.length >= limit || seen.size >= MAX_FETCHES) break
        const search = await post('search', { query: `NYC ${topic} tonight ${date} venue tickets start time` }, budget)
        if (budget.aborted) break
        if (!search) continue
        if (!Array.isArray(search.data.results)) throw new Error('string: invalid search response')
        const urls: string[] = []
        for (const result of search.data.results.slice(0, 50)) {
          if (seen.size >= MAX_FETCHES || urls.length >= Math.min(4, limit - events.length)) break
          const url = result?.url
          if (!webUrl(url)) continue
          if (seen.has(url)) continue
          seen.add(url)
          urls.push(url)
        }
        const batch = await Promise.all(urls.map(async url => {
          const page = await post('fetch', { url, format: 'json', jsonSchema }, budget)
          if (!page) return null
          // Google results from String are signed redirects that expire after six hours.
          const destination = page.finalUrl ?? url
          if (!webUrl(destination) || new URL(destination).pathname.startsWith('/v1/search/link/')) return null
          return eventFromPage(page.data, destination, fetchFn, budget)
        }))
        for (const event of batch) if (event) events.push(event)
      }
      return events
    },
  }
}
