import type { LngLat } from '../../../../src/lib/geo.ts'
import type { EventSource, RawEvent } from './types.ts'

const SOURCE = 'nyc-permits'
const ENDPOINT = 'https://data.cityofnewyork.us/resource/tvpp-9vvx.json'
const TWELVE_HOURS = 12 * 60 * 60 * 1000
const MAX_ROWS = 300
const nyClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

export function utcToNyLocal(d: Date): string {
  return nyClock.format(d).replace(' ', 'T') + d.toISOString().slice(19, 23)
}

export function nyLocalToUtcIso(local: string): string {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?$/.test(local)) throw new RangeError('Invalid NYC time')
  const wall = new Date(local + 'Z')
  if (!wall.toISOString().startsWith(local)) throw new RangeError('Invalid NYC date')
  // Try daylight time first, choosing the earlier occurrence of a repeated fall hour.
  for (const hours of [4, 5]) {
    const candidate = new Date(wall.getTime() + hours * 3_600_000)
    if (utcToNyLocal(candidate).startsWith(local)) return candidate.toISOString()
  }
  throw new RangeError('Nonexistent NYC time')
}

export function geocodeQuery(location: string, borough: string): string | null {
  const place = location.slice(0, 500).split(/:|\s+between\s+/i, 1)[0].trim()
  return place ? [place, borough.trim()].filter(Boolean).join(', ') : null
}

export async function geocode(
  query: string, borough: string | null, fetchFn: typeof fetch, budget?: AbortSignal,
): Promise<LngLat | null> {
  if (!query.trim() || query.length > 600) return null
  const url = new URL('https://geosearch.planninglabs.nyc/v2/search')
  url.search = new URLSearchParams({ text: query, size: '1' }).toString()
  const timeout = AbortSignal.timeout(4000)
  const signal = budget ? AbortSignal.any([timeout, budget]) : timeout
  try {
    const response = await fetchFn(url, { signal })
    if (!response.ok) return null
    const data = await response.json()
    if (!data || typeof data !== 'object' || !('features' in data) || !Array.isArray(data.features)) return null
    const hit = data.features[0]
    if (borough !== null && hit?.properties?.borough !== borough) return null
    const coords = hit?.geometry?.coordinates
    if (!Array.isArray(coords)) return null
    const [lng, lat] = coords
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
    if (lat < 40.47 || lat > 40.93 || lng < -74.27 || lng > -73.68) return null
    return { lng, lat }
  } catch (error) {
    // A failed or timed-out lookup should leave just this event unlocated.
    if (signal.aborted || error instanceof TypeError || error instanceof SyntaxError) return null
    throw error
  }
}

function timestamp(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    return nyLocalToUtcIso(value)
  } catch (error) {
    if (error instanceof RangeError) return null
    throw error
  }
}

function permits(rows: unknown): { event: RawEvent; borough: string }[] {
  if (!Array.isArray(rows)) return []
  const results = []
  for (const row of rows.slice(0, MAX_ROWS)) {
    if (typeof row?.event_id !== 'string' && typeof row?.event_id !== 'number') continue
    const id = String(row.event_id)
    const title = typeof row?.event_name === 'string' ? row.event_name.trim() : ''
    if (!/^\d{1,20}$/.test(id) || !title || /closure|closed|construction|renovation|no amplified|maintenance/i.test(title)) continue
    const startsAt = timestamp(row.start_date_time)
    const endsAt = timestamp(row.end_date_time)
    if (!startsAt || (row.end_date_time != null && !endsAt)) continue
    const borough = typeof row.event_borough === 'string' ? row.event_borough.trim() : ''
    const location = typeof row.event_location === 'string' ? row.event_location : ''
    const event: RawEvent = {
      sourceName: SOURCE, externalId: id, title, description: null, startsAt, endsAt,
      lat: null, lng: null, address: geocodeQuery(location, borough),
      url: ENDPOINT + '?event_id=' + id, imageUrl: null,
      categoryHint: typeof row.event_type === 'string' ? row.event_type : null,
    }
    results.push({ event, borough })
  }
  return results
}

export function parsePermitRows(rows: unknown): RawEvent[] {
  return permits(rows).map(({ event }) => event)
}

function permitsUrl(now: Date, limit: number): URL {
  // Older starts cannot be active within the 12-hour duration cap and crowd out small batches.
  const earliest = utcToNyLocal(new Date(now.getTime() - TWELVE_HOURS))
  const end = utcToNyLocal(new Date(now.getTime() + TWELVE_HOURS))
  const url = new URL(ENDPOINT)
  url.search = new URLSearchParams({
    $select: 'event_id,event_name,event_type,event_borough,event_location,start_date_time,end_date_time',
    $where: `start_date_time >= '${earliest}' AND start_date_time < '${end}' AND end_date_time > '${utcToNyLocal(now)}' AND event_type not in ('Sport - Youth','Sport - Adult','Production Event','Theater Load in and Load Outs','Shooting Permit','Clean-Up')`,
    $order: 'start_date_time',
    $limit: String(Math.min(limit * 3, MAX_ROWS)),
  }).toString()
  return url
}

export function createNycPermitsSource(fetchFn: typeof fetch = fetch): EventSource {
  return {
    name: SOURCE,
    async fetchEvents(now, limit) {
      if (!Number.isSafeInteger(limit) || limit <= 0) return []
      const budget = AbortSignal.timeout(20_000)
      const response = await fetchFn(permitsUrl(now, limit), { signal: AbortSignal.timeout(8000) })
      if (!response.ok) throw new Error(`${SOURCE}: HTTP ${response.status}`)
      const rows = await response.json()
      if (!Array.isArray(rows)) throw new Error(`${SOURCE}: invalid response`)
      const cache = new Map<string, LngLat | null>()
      const events: RawEvent[] = []
      for (const { event, borough } of permits(rows)) {
        if (budget.aborted || events.length >= limit) break
        // Multi-week installations fail normalization and would exhaust the lookup budget.
        if (event.endsAt && Date.parse(event.endsAt) - Date.parse(event.startsAt) > TWELVE_HOURS) continue
        const query = event.address
        if (!query) continue
        if (!cache.has(query) && cache.size < 40) {
          cache.set(query, await geocode(query, borough || null, fetchFn, budget))
        }
        events.push({ ...event, ...cache.get(query) })
      }
      return events
    },
  }
}
