/// <reference types="vite/client" />

export type LngLat = { lng: number; lat: number }

// Fallback when geolocation is denied. Approximate Midtown point.
// TODO: replace with the exact Bilt HQ coordinates once confirmed on site.
export const FALLBACK_LOCATION: LngLat = { lng: -73.9897, lat: 40.7506 }
export const MANHATTAN_CENTER: LngLat = { lng: -73.9857, lat: 40.7484 }

// Free CARTO style needs no key. VITE_MAP_STYLE_URL overrides it (for example a Mapbox style).
export const MAP_STYLE_URL: string =
  import.meta.env?.VITE_MAP_STYLE_URL || 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'

const EARTH_RADIUS_M = 6_371_000

export function distanceMeters(a: LngLat, b: LngLat): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h))
}

// About 80 m per minute is an average city walking pace.
export function walkMinutes(meters: number): number {
  return Math.round(meters / 80)
}
