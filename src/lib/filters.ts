import { distanceMeters } from './geo.ts'
import type { LngLat } from './geo.ts'
import { isActive, isHappeningNow, isStartingSoon } from './time.ts'
import type { Flyer } from './types.ts'

export type FilterId = 'now' | 'soon' | 'walk'

export const WALK_RADIUS_M = 1200

export function applyFilters(
  flyers: Flyer[],
  active: ReadonlySet<FilterId>,
  now: Date,
  origin: LngLat,
): Flyer[] {
  const wantTime = active.has('now') || active.has('soon')
  return flyers
    .filter((f) => {
      if (!isActive(f, now)) return false
      // "now" and "soon" widen the result (OR). "walk" narrows it (AND).
      if (wantTime) {
        const match = (active.has('now') && isHappeningNow(f, now)) || (active.has('soon') && isStartingSoon(f, now))
        if (!match) return false
      }
      if (active.has('walk') && distanceMeters(origin, { lng: f.lng, lat: f.lat }) > WALK_RADIUS_M) return false
      return true
    })
    .sort((a, b) => Number(b.boosted) - Number(a.boosted) || Date.parse(a.starts_at) - Date.parse(b.starts_at))
}
