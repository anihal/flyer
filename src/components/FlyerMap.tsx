import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { Flyer } from '../lib/types.ts'
import { MAP_STYLE_URL, distanceMeters, type LngLat } from '../lib/geo.ts'
import { groupPins, pinTransform, type PinGroup } from '../lib/pinGroups.ts'
import { useDesktop } from '../state/useDesktop.ts'
import PinChooser from './PinChooser.tsx'
import FlyerPin from './FlyerPin.tsx'

// Vite cannot discover MapLibre's dynamically constructed worker filename in production.
maplibregl.setWorkerUrl(workerUrl)

export interface FlyerMapProps {
  flyers: Flyer[]
  now: Date
  origin: LngLat
  selectedId: string | null
  goingCounts: ReadonlyMap<string, number>
  onIntroReady(): void
  onSelect(id: string | null): void
  route?: LngLat[]
  nearby?: boolean
  nightPlan?: boolean
  searchResults?: LngLat[]
  sheetKey?: string
  pickMode?: boolean
  picked?: LngLat | null
  onPick?(p: LngLat): void
  walkRadiusM?: number
  stopNumbers?: ReadonlyMap<string, number>
}

interface MarkerEntry {
  marker: maplibregl.Marker
  el: HTMLElement
  flyer: Flyer
  cancelExit?: () => void
}

const MARKER_CLASS = 'flyer-marker'
const INITIAL_ZOOM = 11.5
const INTRO_CAMERA = { zoom: 14.2, pitch: 45 }
const FLIGHT_MS = 2200
const STYLE_TIMEOUT_MS = 3000
const SELECT_OFFSET_Y = -180 // Keeps the pin above the bottom card.
const MIN_PIN_Y = 285 // Leave room for the filter chips, banner and pin on short screens.
const EASE_MS = 500
const WALK_SOURCE = 'walk-circle'
const YOU_SOURCE = 'you-dot'
const CIRCLE_POINTS = 64
const VOLT = '#d4ff3a'
const HOT = '#ff3d7f'
const ROUTE_SOURCE = 'crawl-route'
const ROUTE_PAD = 60
const DESKTOP_PADDING = { top: 155, bottom: 72, left: 80, right: 96 }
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

/** Adds the shared route source and dashed line layer once per style. */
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

// Project the resting bounds around the bottom anchor, ignoring entrance animation.
function projectPin(map: maplibregl.Map, { flyer, el }: MarkerEntry, selected: boolean, compact = false) {
  const { x, y } = map.project([flyer.lng, flyer.lat])
  const { rotation, scale } = compact ? { rotation: 0, scale: 1 } : pinTransform(flyer, selected)
  const angle = rotation * Math.PI / 180
  const width = el.offsetWidth * scale
  const height = el.offsetHeight * scale
  const halfWidth = width * Math.cos(angle) / 2
  const tilt = width * Math.abs(Math.sin(angle)) / 2
  const shift = height * Math.sin(angle)
  return {
    id: flyer.id,
    left: x - halfWidth + Math.min(0, shift),
    right: x + halfWidth + Math.max(0, shift),
    top: y - height * Math.cos(angle) - tilt,
    bottom: y + tilt,
  }
}

function zIndexFor(f: Flyer, selectedId: string | null): string {
  if (f.id === selectedId) return '30'
  return f.boosted ? '20' : '10'
}

function fadePin(el: HTMLElement, remove: () => void) {
  const button = el.querySelector('button')
  const onEnd = (event: AnimationEvent) => {
    if (event.animationName === 'pin-out') remove()
  }
  const timer = window.setTimeout(remove, 500)
  button?.classList.add('pin-out')
  button?.addEventListener('animationend', onEnd)
  return () => {
    window.clearTimeout(timer)
    button?.removeEventListener('animationend', onEnd)
    button?.classList.remove('pin-out')
  }
}

function scheduleIntro(map: maplibregl.Map, initialOrigin: LngLat, showPins: () => void) {
  let origin = initialOrigin
  let flightEnd = 0
  let active = true
  // Reveal pins even if the style stalls, and ignore a late load after the fallback.
  let timer = window.setTimeout(() => {
    finish()
    map.jumpTo({ center: origin, ...INTRO_CAMERA })
  }, STYLE_TIMEOUT_MS)

  function dispose() {
    active = false
    window.clearTimeout(timer)
    map.off('style.load', fly)
    map.off('movestart', onMove)
  }

  function finish() {
    if (!active) return
    dispose()
    showPins()
  }

  function onMove(event: maplibregl.MapMovementEvent) {
    if (event.originalEvent) finish()
  }

  function fly() {
    window.clearTimeout(timer)
    flightEnd = performance.now() + FLIGHT_MS
    timer = window.setTimeout(() => {
      showPins()
      timer = window.setTimeout(dispose, Math.max(0, flightEnd - performance.now()))
    }, FLIGHT_MS * 0.6)
    map.flyTo({ center: origin, ...INTRO_CAMERA, duration: FLIGHT_MS })
  }

  function recenter(next: LngLat) {
    origin = next
    if (active && !flightEnd) return
    const remaining = flightEnd - performance.now()
    // Retarget a flight in progress without restarting its clock or freezing at a partial zoom.
    if (active && remaining > 0) {
      map.easeTo({ center: next, ...INTRO_CAMERA, duration: remaining })
      return
    }
    map.easeTo({ center: next, duration: EASE_MS })
  }

  map.once('style.load', fly)
  map.on('movestart', onMove)
  return { dispose, finish, recenter, inProgress: () => active }
}

export default function FlyerMap(props: FlyerMapProps) {
  const { nearby, nightPlan, flyers, now, origin, selectedId, goingCounts, onSelect, pickMode, onPick, walkRadiusM, route, stopNumbers, onIntroReady } = props
  const desktop = useDesktop()
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markersRef = useRef(new Map<string, MarkerEntry>())
  const [pinEls, setPinEls] = useState<MarkerEntry[]>([])
  const [groups, setGroups] = useState<PinGroup[]>([])
  const [chooser, setChooser] = useState<{
    ids: string[]
    trigger: HTMLElement
    sheetKey?: string
    selectedId: string | null
  } | null>(null)
  const closeChooser = useCallback(() => setChooser(null), [])
  const [styleLoaded, setStyleLoaded] = useState(false)
  const [reduceMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [showPins, setShowPins] = useState(reduceMotion)
  const introRef = useRef<ReturnType<typeof scheduleIntro> | null>(null)
  const notifiedRef = useRef(false)
  useEffect(() => {
    if (!showPins || notifiedRef.current) return
    notifiedRef.current = true
    onIntroReady()
  }, [showPins, onIntroReady])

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
      ...(reduceMotion ? INTRO_CAMERA : { zoom: INITIAL_ZOOM }),
      attributionControl: { compact: true },
    })
    mapRef.current = map
    if (!reduceMotion) introRef.current = scheduleIntro(map, originRef.current, () => setShowPins(true))
    map.once('load', () => setStyleLoaded(true))
    map.on('movestart', closeChooser)
    map.on('click', (e) => {
      // Pin clicks bubble through the map container before React sees them, so skip them here.
      const target = e.originalEvent.target
      if (target instanceof Element && target.closest(`.${MARKER_CLASS}`)) return
      closeChooser()
      const { onSelect: select, onPick: pick, pickMode: picking } = clickRef.current
      if (picking) {
        pick?.({ lng: e.lngLat.lng, lat: e.lngLat.lat })
        return
      }
      select(null)
    })
    return () => {
      introRef.current?.dispose()
      introRef.current = null
      setShowPins(reduceMotion)
      for (const entry of markers.values()) {
        entry.cancelExit?.()
        entry.marker.remove()
      }
      markers.clear()
      setPinEls([])
      map.remove()
      mapRef.current = null
      setStyleLoaded(false)
    }
  }, [reduceMotion, closeChooser])

  // Diff markers by id so existing pins keep their DOM and do not replay the drop-in.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !showPins) return
    const markers = markersRef.current
    const ids = new Set(flyers.map((f) => f.id))
    // Keep the portal mounted until the inner button finishes fading.
    for (const [id, entry] of markers) {
      if (ids.has(id) || entry.cancelExit) continue
      const cancelExit = fadePin(entry.el, () => {
        cancelExit()
        entry.marker.remove()
        markers.delete(id)
        setPinEls([...markers.values()])
      })
      markers.set(id, { ...entry, cancelExit })
    }
    for (const f of flyers) {
      const existing = markers.get(f.id)
      if (existing) {
        existing.cancelExit?.()
        markers.set(f.id, { ...existing, flyer: f, cancelExit: undefined })
        existing.marker.setLngLat([f.lng, f.lat])
        existing.el.style.zIndex = zIndexFor(f, selectedId)
        continue
      }
      const el = document.createElement('div')
      el.className = MARKER_CLASS
      el.style.zIndex = zIndexFor(f, selectedId)
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([f.lng, f.lat]).addTo(map)
      markers.set(f.id, { marker, el, flyer: f })
    }
    setPinEls([...markers.values()])
  }, [flyers, selectedId, showPins])

  useEffect(() => {
    for (const { el, cancelExit } of pinEls) {
      el.toggleAttribute('inert', Boolean(pickMode || cancelExit))
      el.classList.toggle('pointer-events-none', Boolean(pickMode))
    }
  }, [pickMode, pinEls])

  useLayoutEffect(() => {
    const map = mapRef.current
    if (!map || !pinEls.length) return
    function priority(f: Flyer) {
      if (f.id === selectedId) return 0
      if (stopNumbers?.has(f.id)) return 1
      return f.boosted ? 2 : 3
    }
    const active = pinEls.filter((entry) => !entry.cancelExit)
    active.sort(({ flyer: a }, { flyer: b }) => priority(a) - priority(b) || a.id.localeCompare(b.id))
    const regroup = () => {
      const next = groupPins(active.map((entry) => projectPin(map, entry, entry.flyer.id === selectedId, nightPlan || nearby)))
      const primaryIds = new Set(next.map((group) => group.primaryId))
      // Keep secondary pins laid out so their dimensions and countdowns stay current.
      for (const { flyer, el } of active) el.style.visibility = primaryIds.has(flyer.id) ? '' : 'hidden'
      setGroups(next)
    }
    regroup()
    const observer = new ResizeObserver(regroup)
    for (const { el } of active) observer.observe(el)
    map.on('moveend', regroup)
    return () => {
      observer.disconnect()
      map.off('moveend', regroup)
    }
  }, [pinEls, selectedId, stopNumbers, nightPlan, nearby])

  // Update the canvas before fitting the camera when the desktop rail appears or disappears.
  useLayoutEffect(() => {
    mapRef.current?.resize()
  }, [desktop])

  const searchResults = selectedId || route || pickMode ? undefined : props.searchResults
  // A clock tick can refresh the same venue results. Keep the user's pan and zoom.
  const extent = new maplibregl.LngLatBounds()
  for (const point of searchResults ?? []) extent.extend(point)
  const [west, south, east, north] = extent.isEmpty() ? [] : extent.toArray().flat()
  useEffect(() => {
    const map = mapRef.current
    if (!map || west === undefined) return
    introRef.current?.finish()
    const bounds = new maplibregl.LngLatBounds([west, south, east, north])
    const fit = () => {
      const height = map.getContainer().clientHeight
      map.fitBounds(bounds, {
        padding: desktop ? DESKTOP_PADDING : nearby
          ? { top: Math.min(98, height * 0.23), bottom: height * 0.45 + 18, left: 32, right: 32 }
          : { top: 215, bottom: 135, left: 66, right: 66 },
        ...(nearby && { pitch: 0 }),
        maxZoom: 16,
        duration: EASE_MS,
      })
    }
    fit()
    if (!nearby) return
    map.on('resize', fit)
    return () => { map.off('resize', fit) }
  }, [west, south, east, north, desktop, nearby])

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

  // A single stop still needs camera framing, but a line requires two points.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !styleLoaded) return
    ensureRouteLayer(map)
    const source = map.getSource<maplibregl.GeoJSONSource>(ROUTE_SOURCE)
    if (!route?.length) {
      source?.setData(EMPTY_FC)
      return
    }
    const coords = route.map((p): [number, number] => [p.lng, p.lat])
    source?.setData(coords.length === 1 ? EMPTY_FC : {
      type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords },
    })
    const bounds = new maplibregl.LngLatBounds(coords[0], coords[0])
    for (const c of coords) bounds.extend(c)
    introRef.current?.finish()
    const fitRoute = () => {
      const height = map.getContainer().clientHeight
      const panel = height * PANEL_SHARE
      map.fitBounds(bounds, {
        maxZoom: 16,
        padding: desktop ? DESKTOP_PADDING : {
          top: nightPlan ? Math.min(105, height * 0.22) : ROUTE_PAD + FILTER_BAR_PX,
          left: ROUTE_PAD, right: ROUTE_PAD, bottom: panel + (nightPlan ? 24 : ROUTE_PAD),
        },
        duration: EASE_MS,
      })
    }
    fitRoute()
    map.on('resize', fitRoute)
    return () => { map.off('resize', fitRoute) }
  }, [styleLoaded, route, desktop, nightPlan])

  // Let the user place the pin without the intro moving the map under their finger.
  useEffect(() => {
    if (!pickMode || !introRef.current?.inProgress()) return
    introRef.current.finish()
    mapRef.current?.stop()
  }, [pickMode])

  // Re-center when origin moves after creation (first GPS fix), ignoring small jitter.
  const easedOriginRef = useRef(origin)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const next = { lng: origin.lng, lat: origin.lat }
    if (distanceMeters(easedOriginRef.current, next) < RECENTER_MIN_M) return
    easedOriginRef.current = next
    if (selectedId || route || pickMode || nearby) return
    if (introRef.current) introRef.current.recenter(next)
    else map.easeTo({ center: next, duration: EASE_MS })
  }, [origin.lng, origin.lat, selectedId, route, pickMode, nearby])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedId) return
    const f = flyers.find((x) => x.id === selectedId)
    if (!f) return
    const height = map.getContainer().clientHeight
    const offsetY = desktop ? 0 : nightPlan ? -height * 0.26 : Math.max(SELECT_OFFSET_Y, MIN_PIN_Y - height / 2)
    const camera = introRef.current?.inProgress() ? INTRO_CAMERA : {}
    introRef.current?.finish()
    map.easeTo({ center: [f.lng, f.lat], ...camera, offset: [0, offsetY], duration: EASE_MS })
    // Re-centering on every flyers refresh would fight the user's panning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, desktop, nightPlan])

  const byPrimary = new Map(groups.map((group) => [group.primaryId, group.ids]))
  const group = chooser && byPrimary.get(chooser.ids[0])
  const current = new Map(flyers.map((f) => [f.id, f]))
  if (chooser && (
    pickMode || chooser.sheetKey !== props.sheetKey || chooser.selectedId !== selectedId ||
    group?.length !== chooser.ids.length || chooser.ids.some((id, i) => id !== group[i] || !current.has(id))
  )) setChooser(null)

  function select(id: string) {
    closeChooser()
    onSelect(id)
  }

  function zoom(delta: number) {
    const map = mapRef.current
    if (!map) return
    introRef.current?.finish()
    map.zoomTo(map.getZoom() + delta)
  }

  return (
    <>
      <div ref={containerRef} className="h-full w-full" />
      {desktop && (
        <div className="absolute right-5 bottom-18 z-40 grid divide-y divide-paper/20 overflow-hidden rounded-xl border border-paper/30 bg-ink text-2xl text-paper shadow-lg">
          <button type="button" aria-label="Zoom in" className="size-11 cursor-pointer hover:bg-paper/10 focus-visible:text-volt" onClick={() => zoom(1)}>+</button>
          <button type="button" aria-label="Zoom out" className="size-11 cursor-pointer hover:bg-paper/10 focus-visible:text-volt" onClick={() => zoom(-1)}>−</button>
        </div>
      )}
      {chooser && (
        <PinChooser
          flyers={chooser.ids.flatMap((id) => current.get(id) ?? [])}
          trigger={chooser.trigger}
          stopNumbers={stopNumbers}
          onClose={closeChooser}
          onSelect={select}
        />
      )}
      {pinEls.map(({ flyer: f, el }, i) => {
        const ids = byPrimary.get(f.id)
        return createPortal(
          <FlyerPin
            key={f.id}
            flyer={f}
            now={now}
            index={i}
            selected={f.id === selectedId}
            goingCount={goingCounts.get(f.id) ?? 0}
            nearby={nearby}
            compact={nightPlan || nearby}
            stopNumber={stopNumbers?.get(f.id)}
            groupCount={ids?.length}
            onSelect={(id) => {
              const trigger = el.querySelector('button')
              if (!ids || ids.length < 2 || !trigger) return select(id)
              setChooser({ ids, trigger, selectedId, sheetKey: props.sheetKey })
            }}
          />,
          el,
          f.id,
        )
      })}
    </>
  )
}
