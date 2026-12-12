import { distanceMeters, type LngLat } from './geo.ts'
import type { Flyer, Vibe } from './types.ts'

export type PickReason = 'friends' | 'vibe' | 'nearby'
type Candidate = Pick<Flyer, 'id' | 'vibe' | 'lat' | 'lng' | 'starts_at'>

export function recommendFlyers(
  flyers: readonly Candidate[],
  preferredVibes: ReadonlySet<Vibe>,
  neighborGoingIds: ReadonlySet<string>,
  origin: LngLat,
): { id: string; reason: PickReason }[] {
  const ranked = flyers.map((flyer) => ({
    id: flyer.id,
    friends: neighborGoingIds.has(flyer.id),
    vibe: preferredVibes.has(flyer.vibe),
    distance: distanceMeters(origin, flyer),
    start: Date.parse(flyer.starts_at),
  }))
  // Stable sort leaves exact ties in map order.
  ranked.sort((a, b) =>
    Number(b.friends) - Number(a.friends) ||
    Number(b.vibe) - Number(a.vibe) ||
    a.distance - b.distance ||
    a.start - b.start,
  )
  const picks = new Map<string, PickReason>()
  for (const { id, friends, vibe } of ranked) {
    if (picks.has(id)) continue
    picks.set(id, friends ? 'friends' : vibe ? 'vibe' : 'nearby')
    if (picks.size === 3) break
  }
  return Array.from(picks, ([id, reason]) => ({ id, reason }))
}
