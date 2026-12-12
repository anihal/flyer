import { distanceMeters } from './geo.ts'
import type { LngLat } from './geo.ts'
import { isActive, isHappeningNow, isStartingSoon } from './time.ts'
import type { Flyer } from './types.ts'

export type FilterId = 'now' | 'soon' | 'walk' | 'neighbors' | 'bilt' | 'paid'

export const WALK_RADIUS_M = 1200

export function applyFilters(
  flyers: Flyer[],
  active: ReadonlySet<FilterId>,
  now: Date,
  origin: LngLat,
  neighborGoingIds: ReadonlySet<string> = new Set(),
  // Crawl stops, which a Bilt Crawl Pass covers. Boosted flyers are Bilt Drops.
  biltIds: ReadonlySet<string> = new Set(),
  // Events covered by a pass the user bought.
  paidIds: ReadonlySet<string> = new Set(),
): Flyer[] {
  const wantTime = active.has('now') || active.has('soon')
  return flyers
    .filter((f) => {
      if (!isActive(f, now)) return false
      // "now" and "soon" widen the result (OR). "walk", "neighbors", "bilt" and "paid" narrow it (AND).
      if (wantTime) {
        const match = (active.has('now') && isHappeningNow(f, now)) || (active.has('soon') && isStartingSoon(f, now))
        if (!match) return false
      }
      if (active.has('walk') && distanceMeters(origin, { lng: f.lng, lat: f.lat }) > WALK_RADIUS_M) return false
      if (active.has('neighbors') && !neighborGoingIds.has(f.id)) return false
      if (active.has('bilt') && !f.boosted && !biltIds.has(f.id)) return false
      if (active.has('paid') && !paidIds.has(f.id)) return false
      return true
    })
    .sort((a, b) => Number(b.boosted) - Number(a.boosted) || Date.parse(a.starts_at) - Date.parse(b.starts_at))
}
