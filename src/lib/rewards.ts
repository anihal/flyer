import type { LngLat } from './geo.ts'
import { nightKey } from './time.ts'
import type { Flyer } from './types.ts'

// Approximate seed neighborhoods. South and west edges are inclusive.
const boxes = [
  { name: 'Lower East Side', south: 40.713, north: 40.724, west: -73.993, east: -73.973 },
  { name: 'East Village', south: 40.724, north: 40.735, west: -73.993, east: -73.973 },
  { name: 'West Village', south: 40.728, north: 40.738, west: -74.011, east: -73.995 },
  { name: 'SoHo', south: 40.719, north: 40.728, west: -74.006, east: -73.995 },
  { name: 'Williamsburg', south: 40.707, north: 40.725, west: -73.968, east: -73.94 },
  { name: 'Midtown', south: 40.747, north: 40.766, west: -73.998, east: -73.969 },
  { name: 'Chelsea', south: 40.738, north: 40.747, west: -74.009, east: -73.992 },
  { name: 'Flatiron', south: 40.738, north: 40.747, west: -73.992, east: -73.982 },
] as const

export function neighborhoodFor({ lat, lng }: LngLat): string | null {
  return boxes.find(({ south, north, west, east }) =>
    lat >= south && lat < north && lng >= west && lng < east,
  )?.name ?? null
}

export function neighborhoodBadges(goingFlyers: Pick<Flyer, 'starts_at' | 'lat' | 'lng'>[]) {
  const visits = new Map<string, Set<string>>()
  for (const { lat, lng, starts_at } of goingFlyers) {
    const neighborhood = neighborhoodFor({ lat, lng })
    if (!neighborhood) continue
    const start = new Date(starts_at)
    if (!Number.isFinite(start.getTime())) continue
    const nights = visits.get(neighborhood) ?? new Set<string>()
    nights.add(nightKey(start))
    visits.set(neighborhood, nights)
  }
  return Array.from(visits, ([neighborhood, nights]) => ({ neighborhood, nights: nights.size }))
    .sort((a, b) => b.nights - a.nights)
}
