import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import { MANHATTAN_CENTER, MAP_STYLE_URL } from './lib/geo'

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current) return
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE_URL,
      center: [MANHATTAN_CENTER.lng, MANHATTAN_CENTER.lat],
      zoom: 13.5,
      attributionControl: { compact: true },
    })
    return () => map.remove()
  }, [])

  return (
    <div className="relative h-full w-full">
      {/* MapLibre CSS sets position: relative on the container, so the wrapper owns the positioning. */}
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" />
      </div>
      <h1 className="pointer-events-none absolute left-4 top-4 font-display text-3xl tracking-tight text-volt drop-shadow">
        FLYER
      </h1>
    </div>
  )
}
