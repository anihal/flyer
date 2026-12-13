import { useEffect, useState } from 'react'
import { FALLBACK_LOCATION, distanceMeters } from '../lib/geo.ts'
import type { LngLat } from '../lib/geo.ts'

type LocationState = { origin: LngLat; source: 'gps' | 'fallback' | 'demo' }

// Moves under this distance are GPS jitter. Ignoring them avoids refetching nearby events.
const MIN_MOVE_METERS = 25

export function useLocation(rehearsal = false): LocationState {
  const [state, setState] = useState<LocationState>(rehearsal
    ? { origin: { lng: -73.959, lat: 40.718 }, source: 'demo' }
    : { origin: FALLBACK_LOCATION, source: 'fallback' })

  useEffect(() => {
    if (rehearsal) return
    if (!('geolocation' in navigator) || !navigator.geolocation) {
      console.info('Geolocation unavailable, using fallback location')
      return
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const next: LngLat = { lng: pos.coords.longitude, lat: pos.coords.latitude }
        // Functional update compares against the last accepted origin, not a stale closure.
        setState((prev) => {
          // The first GPS fix always replaces the fallback, however close it is.
          if (prev.source === 'gps' && distanceMeters(prev.origin, next) < MIN_MOVE_METERS) return prev
          return { origin: next, source: 'gps' }
        })
      },
      (err) => {
        // Keep the current origin so a denied or slow fix never blocks the map.
        console.info(`Geolocation error (${err.code}): ${err.message}`)
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    )

    return () => navigator.geolocation.clearWatch(watchId)
  }, [rehearsal])

  return state
}
