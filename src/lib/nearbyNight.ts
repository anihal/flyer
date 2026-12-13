import { distanceMeters, walkMinutes } from './geo.ts'
import { WALK_RADIUS_M } from './nightStitcher.ts'
import { nightKey } from './time.ts'
import type { Flyer } from './types.ts'

type Stop = { flyer: Flyer, minutes: number }

export function nearbyEvents(anchor: Flyer, flyers: Flyer[], now: Date) {
  const before: Stop[] = []
  const after: Stop[] = []
  const start = Date.parse(anchor.starts_at)
  const end = Date.parse(anchor.ends_at)
  if (!(start < end && end > now.getTime())) return { before, after }
  const night = nightKey(new Date(start))

  for (const flyer of flyers) {
    if (flyer.id === anchor.id) continue
    const from = Date.parse(flyer.starts_at)
    const to = Date.parse(flyer.ends_at)
    if (!(from < to && to > now.getTime())) continue
    const meters = distanceMeters(anchor, flyer)
    if (!Number.isFinite(meters) || meters > WALK_RADIUS_M || nightKey(new Date(from)) !== night) continue

    const minutes = walkMinutes(meters)
    const walk = minutes * 60_000
    if (to + walk <= start) before.push({ flyer, minutes })
    if (from >= end + walk) after.push({ flyer, minutes })
  }

  // For equal walks, minimize the gap between events.
  before.sort((a, b) => a.minutes - b.minutes || Date.parse(b.flyer.ends_at) - Date.parse(a.flyer.ends_at))
  after.sort((a, b) => a.minutes - b.minutes || Date.parse(a.flyer.starts_at) - Date.parse(b.flyer.starts_at))
  return { before, after }
}

export function nearbyNight(anchor: Flyer, flyers: Flyer[], now: Date) {
  const { before, after } = nearbyEvents(anchor, flyers, now)
  return { dinner: before.filter(({ flyer }) => flyer.vibe === 'food'), after }
}
