import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as maplibregl from 'maplibre-gl'
import type { Flyer } from '../lib/types.ts'
import { MAP_STYLE_URL, distanceMeters, type LngLat } from '../lib/geo.ts'
import FlyerPin from './FlyerPin.tsx'

export interface FlyerMapProps {
  flyers: Flyer[]
  now: Date
  origin: LngLat
  selectedId: string | null
  goingCounts: ReadonlyMap<string, number>
  onSelect(id: string | null): void
  route?: LngLat[]
  pickMode?: boolean
  picked?: LngLat | null
  onPick?(p: LngLat): void
  walkRadiusM?: number
  stopNumbers?: ReadonlyMap<string, number>
}

interface MarkerEntry {
  marker: maplibregl.Marker
  el: HTMLElement
}

const MARKER_CLASS = 'flyer-marker'
const PIN_OUT_CLASS = 'pin-out'
const PIN_OUT_FALLBACK_MS = 500 // Reduced motion disables the animation, so animationend never fires.
const INITIAL_ZOOM = 14
const SELECT_OFFSET_Y = -180 // Keeps the pin above the bottom card.
const EASE_MS = 500
const WALK_SOURCE = 'walk-circle'
const YOU_SOURCE = 'you-dot'
const CIRCLE_POINTS = 64
const VOLT = '#d4ff3a'
const HOT = '#ff3d7f'
const ROUTE_SOURCE = 'crawl-route'
const ROUTE_PAD = 60
// Extra top room for the filter bar; the crawl panel covers this share of the bottom.
const FILTER_BAR_PX = 140
const PANEL_SHARE = 0.45
const METERS_PER_DEG_LAT = 111_320
// GPS jitter below this does not re-center the map.
const RECENTER_MIN_M = 100

// Derived from MapLibre's types so we do not import the transitive @types/geojson directly.
type GeoData = Parameters<maplibregl.GeoJSONSource['setData']>[0]

const EMPTY_FC: GeoData = { type: 'FeatureCollection', features: [] }

/** Closed polygon ring approximating a circle of radiusM meters around c. */
function circlePolygon(c: LngLat, radiusM: number): GeoData {
  const mPerDegLng = METERS_PER_DEG_LAT * Math.cos((c.lat * Math.PI) / 180)
  const ring: [number, number][] = []
  for (let i = 0; i <= CIRCLE_POINTS; i++) {
    const a = (i / CIRCLE_POINTS) * 2 * Math.PI
    ring.push([c.lng + (radiusM * Math.cos(a)) / mPerDegLng, c.lat + (radiusM * Math.sin(a)) / METERS_PER_DEG_LAT])
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }
}

/** Adds the walk-circle and "you" dot sources and layers once per style. */
function ensureWalkLayers(map: maplibregl.Map): void {
  if (map.getSource(WALK_SOURCE)) return
  map.addSource(WALK_SOURCE, { type: 'geojson', data: EMPTY_FC })
  map.addSource(YOU_SOURCE, { type: 'geojson', data: EMPTY_FC })
  map.addLayer({ id: 'walk-fill', type: 'fill', source: WALK_SOURCE, paint: { 'fill-color': VOLT, 'fill-opacity': 0.12 } })
  map.addLayer({ id: 'walk-line', type: 'line', source: WALK_SOURCE, paint: { 'line-color': VOLT, 'line-width': 2 } })
  map.addLayer({
    id: 'you-dot',
    type: 'circle',
    source: YOU_SOURCE,
    paint: { 'circle-radius': 7, 'circle-color': '#2f7bff', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 },
  })
}

/** Adds the crawl route source and dashed line layer once per style. */
function ensureRouteLayer(map: maplibregl.Map): void {
  if (map.getSource(ROUTE_SOURCE)) return
  map.addSource(ROUTE_SOURCE, { type: 'geojson', data: EMPTY_FC })
  map.addLayer({
    id: 'crawl-route-line',
    type: 'line',
    source: ROUTE_SOURCE,
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': HOT, 'line-width': 4, 'line-dasharray': [1.5, 1] },
  })
}

function zIndexFor(f: Flyer, selectedId: string | null): string {
  if (f.id === selectedId) return '30'
  return f.boosted ? '20' : '10'
}

export default function FlyerMap(props: FlyerMapProps) {
  const { flyers, now, origin, selectedId, goingCounts, onSelect, pickMode, onPick, walkRadiusM, route, stopNumbers } = props
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markersRef = useRef(new Map<string, MarkerEntry>())
  const [pinEls, setPinEls] = useState<ReadonlyMap<string, HTMLElement>>(new Map())
  const [styleLoaded, setStyleLoaded] = useState(false)
  // Flyers that just left `flyers` keep rendering until their fade-out ends.
  const [leaving, setLeaving] = useState<ReadonlyMap<string, Flyer>>(new Map())
  const [prevFlyers, setPrevFlyers] = useState(flyers)
  if (flyers !== prevFlyers) {
    setPrevFlyers(flyers)
    const ids = new Set(flyers.map((f) => f.id))
    const next = new Map([...leaving].filter(([id]) => !ids.has(id)))
    for (const f of prevFlyers) if (!ids.has(f.id)) next.set(f.id, f)
    if (next.size > 0 || leaving.size > 0) setLeaving(next)
  }

  // Click handler reads the latest props through this ref, so the map is created only once.
  const clickRef = useRef({ onSelect, onPick, pickMode })
  useEffect(() => {
    clickRef.current = { onSelect, onPick, pickMode }
  })
  const originRef = useRef(origin)

  useEffect(() => {
    if (!containerRef.current) return
    const markers = markersRef.current
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE_URL,
      center: [originRef.current.lng, originRef.current.lat],
      zoom: INITIAL_ZOOM,
      attributionControl: { compact: true },
    })
    mapRef.current = map
    map.once('load', () => setStyleLoaded(true))
    map.on('click', (e) => {
      // Pin clicks bubble through the map container before React sees them, so skip them here.
      const target = e.originalEvent.target
      if (target instanceof Element && target.closest(`.${MARKER_CLASS}`)) return
      const { onSelect: select, onPick: pick, pickMode: picking } = clickRef.current
      if (picking) {
        pick?.({ lng: e.lngLat.lng, lat: e.lngLat.lat })
        return
      }
      select(null)
    })
    return () => {
      for (const { marker } of markers.values()) marker.remove()
      markers.clear()
      setPinEls(new Map())
      map.remove()
      mapRef.current = null
      setStyleLoaded(false)
    }
  }, [])

  // Diff markers by id so existing pins keep their DOM and do not replay the drop-in.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const markers = markersRef.current
    const ids = new Set(flyers.map((f) => f.id))
    let changed = false
    for (const [id, entry] of markers) {
      if (ids.has(id) || leaving.has(id)) continue
      entry.marker.remove()
      markers.delete(id)
      changed = true
    }
    for (const f of flyers) {
      const existing = markers.get(f.id)
      if (existing) {
        // A flyer that came back mid-fade keeps its marker, so undo the fade.
        existing.el.querySelector('button')?.classList.remove(PIN_OUT_CLASS)
        existing.marker.setLngLat([f.lng, f.lat])
        existing.el.style.zIndex = zIndexFor(f, selectedId)
        continue
      }
      const el = document.createElement('div')
      el.className = MARKER_CLASS
      el.style.zIndex = zIndexFor(f, selectedId)
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([f.lng, f.lat]).addTo(map)
      markers.set(f.id, { marker, el })
      changed = true
    }
    if (!changed) return
    setPinEls(new Map([...markers].map(([id, entry]) => [id, entry.el])))
  }, [flyers, selectedId, leaving])

  // Fade leaving pins on the inner button (MapLibre owns the outer el's transform), then drop the marker.
  useEffect(() => {
    const markers = markersRef.current
    const cleanups: Array<() => void> = []
    for (const id of leaving.keys()) {
      const entry = markers.get(id)
      const button = entry?.el.querySelector('button')
      if (!entry || !button) {
        // Nothing to fade: drop it now so it never stays in `leaving`.
        entry?.marker.remove()
        markers.delete(id)
        setLeaving((prev) => new Map([...prev].filter(([k]) => k !== id)))
        continue
      }
      button.classList.add(PIN_OUT_CLASS)
      const finish = () => {
        entry.marker.remove()
        markers.delete(id)
        setLeaving((prev) => new Map([...prev].filter(([k]) => k !== id)))
        setPinEls(new Map([...markers].map(([k, e]) => [k, e.el])))
      }
      // Child animations (pulse ring, badge pop) bubble animationend too, so match ours only.
      const onEnd = (e: AnimationEvent) => {
        if (e.target === button && e.animationName === PIN_OUT_CLASS) finish()
      }
      const timer = window.setTimeout(finish, PIN_OUT_FALLBACK_MS)
      button.addEventListener('animationend', onEnd)
      cleanups.push(() => {
        window.clearTimeout(timer)
        button.removeEventListener('animationend', onEnd)
      })
    }
    return () => cleanups.forEach((c) => c())
  }, [leaving])

  // Walk circle and "you" dot. Empty data hides them when the walk filter is off.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !styleLoaded) return
    ensureWalkLayers(map)
    const walk = map.getSource<maplibregl.GeoJSONSource>(WALK_SOURCE)
    const you = map.getSource<maplibregl.GeoJSONSource>(YOU_SOURCE)
    if (walkRadiusM === undefined) {
      walk?.setData(EMPTY_FC)
      you?.setData(EMPTY_FC)
      return
    }
    const c = { lng: origin.lng, lat: origin.lat }
    walk?.setData(circlePolygon(c, walkRadiusM))
    you?.setData({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [c.lng, c.lat] } })
  }, [styleLoaded, walkRadiusM, origin.lng, origin.lat])

  // Crawl route line. Empty data hides it when no crawl is open.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !styleLoaded) return
    ensureRouteLayer(map)
    const source = map.getSource<maplibregl.GeoJSONSource>(ROUTE_SOURCE)
    if (!route || route.length < 2) {
      source?.setData(EMPTY_FC)
      return
    }
    const coords = route.map((p): [number, number] => [p.lng, p.lat])
    source?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } })
    const bounds = new maplibregl.LngLatBounds(coords[0], coords[0])
    for (const c of coords) bounds.extend(c)
    const panel = map.getContainer().clientHeight * PANEL_SHARE
    map.fitBounds(bounds, {
      padding: { top: ROUTE_PAD + FILTER_BAR_PX, left: ROUTE_PAD, right: ROUTE_PAD, bottom: ROUTE_PAD + panel },
      duration: EASE_MS,
    })
  }, [styleLoaded, route])

  // Re-center when origin moves after creation (first GPS fix), ignoring small jitter.
  const easedOriginRef = useRef(origin)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const next = { lng: origin.lng, lat: origin.lat }
    if (distanceMeters(easedOriginRef.current, next) < RECENTER_MIN_M) return
    easedOriginRef.current = next
    map.easeTo({ center: [next.lng, next.lat], duration: EASE_MS })
  }, [origin.lng, origin.lat])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedId) return
    const f = flyers.find((x) => x.id === selectedId)
    if (!f) return
    map.easeTo({ center: [f.lng, f.lat], offset: [0, SELECT_OFFSET_Y], duration: EASE_MS })
    // Re-centering on every flyers refresh would fight the user's panning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  // In pick mode, pins ignore taps so every tap reaches the map's click handler.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    el.classList.toggle('flyer-picking', Boolean(pickMode))
  }, [pickMode])

  return (
    <>
      <div ref={containerRef} className="h-full w-full" />
      {[...flyers, ...leaving.values()].map((f, i) => {
        const el = pinEls.get(f.id)
        if (!el) return null
        return createPortal(
          <FlyerPin
            key={f.id}
            flyer={f}
            now={now}
            index={i}
            selected={f.id === selectedId}
            goingCount={goingCounts.get(f.id) ?? 0}
            stopNumber={stopNumbers?.get(f.id)}
            onSelect={onSelect}
          />,
          el,
          f.id,
        )
      })}
    </>
  )
}
