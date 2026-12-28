import type { Flyer, Vibe } from '../../../src/lib/types.ts'
import type { RawEvent } from './sources/types.ts'

const HOUR_MS = 3_600_000
export const TONIGHT_HORIZON_MS = 12 * HOUR_MS
export const MAX_DURATION_MS = 12 * HOUR_MS
const DEFAULT_DURATION_MS = 3 * HOUR_MS
const NYC = { south: 40.47, north: 40.93, west: -74.27, east: -73.68 }

const keywords: readonly [RegExp, Vibe][] = [
  [/\b(farmers?['’]? market|food|dinner|brunch|tasting)\b/i, 'food'],
  [/\b(sale|shopping|bazaar|market)\b/i, 'shopping'],
  [/\b(parade|outdoors?|run|walk|hike)\b/i, 'outdoors'],
  [/\b(music|concert|jazz|dj)\b/i, 'music'],
  [/\b(comedy|stand-up|improv)\b/i, 'comedy'],
  [/\b(art|gallery|exhibition)\b/i, 'art'],
  [/\b(drinks?|cocktails?|happy hour)\b/i, 'drinks'],
  [/\b(party|dance)\b/i, 'party'],
]

function classify(text: string): Vibe | undefined {
  return keywords.find(([pattern]) => pattern.test(text))?.[1]
}

function normalizeTitle(title: string): string {
  const trimmed = title.slice(0, 4000).trim()
  const formatted = trimmed === trimmed.toUpperCase()
    ? trimmed.toLowerCase().replace(/(^|[\s-])\p{L}/gu, letter => letter.toUpperCase())
    : trimmed
  return Array.from(formatted).slice(0, 80).join('').trimEnd()
}

export function inNycBounds(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && lat >= NYC.south && lat <= NYC.north
    && Number.isFinite(lng) && lng >= NYC.west && lng <= NYC.east
}

export function isWebUrl(url: unknown): url is string {
  return typeof url === 'string' && url.length <= 2048 && /^https?:\/\//i.test(url) && URL.canParse(url)
}

export function normalizeEvent(raw: RawEvent, now: Date): Omit<Flyer, 'id' | 'created_by'> | null {
  const { lat, lng } = raw
  if (lat === null || lng === null || !inNycBounds(lat, lng)) return null
  if (!isWebUrl(raw.url) || raw.startsAt.length > 64 || (raw.endsAt?.length ?? 0) > 64) return null

  const start = Date.parse(raw.startsAt)
  const end = raw.endsAt === null ? start + DEFAULT_DURATION_MS : Date.parse(raw.endsAt)
  const current = now.getTime()
  if (![start, end, current].every(Number.isFinite)) return null
  if (end <= current || start > current + TONIGHT_HORIZON_MS) return null
  if (end <= start || end - start > MAX_DURATION_MS) return null

  const title = normalizeTitle(raw.title)
  if (!title) return null
  return {
    title,
    description: raw.description?.slice(0, 4000) ?? null,
    vibe: classify(raw.categoryHint?.slice(0, 200) ?? '') ?? classify(title) ?? 'popup',
    lat,
    lng,
    address: raw.address?.slice(0, 500) ?? null,
    starts_at: new Date(start).toISOString(),
    ends_at: new Date(end).toISOString(),
    image_url: isWebUrl(raw.imageUrl) ? raw.imageUrl : null,
    source: 'web',
    source_url: raw.url,
    boosted: false,
  }
}
