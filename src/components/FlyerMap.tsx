import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as maplibregl from 'maplibre-gl'
import type { Flyer } from '../lib/types.ts'
import { MAP_STYLE_URL, type LngLat } from '../lib/geo.ts'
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
}

interface MarkerEntry {
  marker: maplibregl.Marker
  el: HTMLElement
}

const MARKER_CLASS = 'flyer-marker'
const INITIAL_ZOOM = 14
const SELECT_OFFSET_Y = -180 // Keeps the pin above the bottom card.
const EASE_MS = 500

function zIndexFor(f: Flyer, selectedId: string | null): string {
  if (f.id === selectedId) return '30'
  return f.boosted ? '20' : '10'
}

export default function FlyerMap(props: FlyerMapProps) {
  const { flyers, now, origin, selectedId, goingCounts, onSelect, pickMode, onPick } = props
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markersRef = useRef(new Map<string, MarkerEntry>())
  const [pinEls, setPinEls] = useState<ReadonlyMap<string, HTMLElement>>(new Map())
  // Later tasks add overlay layers once the style is ready.
  const [, setStyleLoaded] = useState(false)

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
      if (ids.has(id)) continue
      entry.marker.remove()
      markers.delete(id)
      changed = true
    }
    for (const f of flyers) {
      const existing = markers.get(f.id)
      if (existing) {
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
  }, [flyers, selectedId])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedId) return
    const f = flyers.find((x) => x.id === selectedId)
    if (!f) return
    map.easeTo({ center: [f.lng, f.lat], offset: [0, SELECT_OFFSET_Y], duration: EASE_MS })
    // Re-centering on every flyers refresh would fight the user's panning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  return (
    <>
      <div ref={containerRef} className="h-full w-full" />
      {flyers.map((f, i) => {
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
            onSelect={onSelect}
          />,
          el,
          f.id,
        )
      })}
    </>
  )
}
