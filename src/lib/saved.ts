import { flyerOccurrence, isActive } from './time.ts'
import type { Flyer } from './types.ts'

const LIMIT = 200
type Bookmark = { id: string; occurrence: string }

export function savedKey(mode: 'local' | 'supabase', userId: string) {
  return `flyer:saved:v1:${mode}:${userId}`
}

export function parseSaved(raw: string | null): Bookmark[] {
  if (!raw || raw.length > 65536) return []
  try {
    const rows: unknown = JSON.parse(raw)
    if (!Array.isArray(rows)) return []
    return rows.slice(0, LIMIT).flatMap((row) => {
      if (typeof row?.id !== 'string' || !row.id || row.id.length > 128) return []
      if (typeof row.occurrence !== 'string' || row.occurrence.length > 64 || !Number.isFinite(Date.parse(row.occurrence))) return []
      return [{ id: row.id, occurrence: row.occurrence }]
    })
  } catch {
    // A damaged local cache should never block the card.
    return []
  }
}

export function activeSaved(records: Bookmark[], flyers: Flyer[], now: Date) {
  const saved = new Map(records.map((row) => [row.id, row.occurrence]))
  return flyers.filter((f) => saved.has(f.id) && isActive(f, now) && saved.get(f.id) === flyerOccurrence(f, now))
}

export function toggleBookmark(records: Bookmark[], flyer: Flyer, now: Date) {
  const stamp = flyerOccurrence(flyer, now)
  const rest = records.filter((row) => row.id !== flyer.id)
  if (!isActive(flyer, now) || records.some((row) => row.id === flyer.id && row.occurrence === stamp)) return rest
  return [{ id: flyer.id, occurrence: stamp }, ...rest].slice(0, LIMIT)
}
