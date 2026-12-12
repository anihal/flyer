import { useState } from 'react'
import { getBackend } from '../lib/backend/index.ts'
import { activeSaved, parseSaved, savedKey, toggleBookmark } from '../lib/saved.ts'
import type { Flyer } from '../lib/types.ts'

function load(key: string | null) {
  try {
    return { key, records: parseSaved(key ? localStorage.getItem(key) : null), memoryOnly: false }
  } catch {
    return { key, records: [], memoryOnly: true }
  }
}

export function useBookmarks(meId: string | null, flyers: Flyer[], now: Date) {
  const key = meId && savedKey(getBackend().mode, meId)
  const [state, setState] = useState(() => load(key))
  if (key !== state.key) setState(load(key))
  const savedFlyers = activeSaved(state.records, flyers, now)

  function toggleSaved(flyer: Flyer) {
    if (!key) return
    const active = new Set(savedFlyers.map((f) => f.id))
    const records = toggleBookmark(state.records.filter((r) => active.has(r.id)), flyer, now)
    try {
      localStorage.setItem(key, JSON.stringify(records))
      setState({ key, records, memoryOnly: false })
    } catch {
      setState({ key, records, memoryOnly: true })
    }
  }

  return { savedFlyers, toggleSaved, memoryOnly: state.memoryOnly }
}
