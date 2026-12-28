import { useSavedRows } from './useSavedRows.ts'
import { getBackend } from '../lib/backend/index.ts'
import { activeSaved, parseSaved, savedKey, toggleBookmark } from '../lib/saved.ts'
import type { Flyer } from '../lib/types.ts'

export function useBookmarks(meId: string | null, flyers: Flyer[], now: Date) {
  const key = meId && savedKey(getBackend().mode, meId)
  const [records, save, memoryOnly] = useSavedRows(key, parseSaved)
  const savedFlyers = activeSaved(records, flyers, now)

  function toggleSaved(flyer: Flyer) {
    const active = new Set(savedFlyers.map((f) => f.id))
    save(toggleBookmark(records.filter((r) => active.has(r.id)), flyer, now))
  }

  return { savedFlyers, toggleSaved, memoryOnly }
}
