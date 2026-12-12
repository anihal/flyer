import { useEffect, useMemo, useState } from 'react'
import FlyerMap from './components/FlyerMap.tsx'
import { FlyerCard } from './components/FlyerCard.tsx'
import { useFlyerData } from './state/useFlyerData.ts'
import { useLocation } from './state/useLocation.ts'

const TOAST_MS = 2500

function readDeepLink(): string | null {
  return new URLSearchParams(window.location.search).get('flyer')
}

// replaceState keeps the share link in the address bar without adding history entries.
function writeDeepLink(id: string | null): void {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set('flyer', id)
  else url.searchParams.delete('flyer')
  window.history.replaceState(null, '', url)
}

export default function App() {
  const data = useFlyerData()
  const { origin } = useLocation()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [deepLinkHandled, setDeepLinkHandled] = useState(false)

  const goingCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of data.rsvps) {
      if (r.status === 'going') counts.set(r.flyer_id, (counts.get(r.flyer_id) ?? 0) + 1)
    }
    return counts
  }, [data.rsvps])

  const selected = data.flyers.find((f) => f.id === selectedId) ?? null

  // Adjust state during render, not in an effect, to avoid an extra render pass.
  // Read ?flyer= only after a successful first load, so a valid link never toasts "ended".
  // A failed load leaves the URL alone, so the shared link still works on reload.
  if (data.loaded && !data.error && !deepLinkHandled) {
    setDeepLinkHandled(true)
    const id = readDeepLink()
    if (id && data.flyers.some((f) => f.id === id)) setSelectedId(id)
    else if (id) setToast('That flyer has ended')
  }

  // The 60 s tick drops ended flyers; close an open card when its flyer goes.
  if (selectedId && !selected && deepLinkHandled) {
    setSelectedId(null)
    setToast('That one just ended')
  }

  // Also clears a bogus ?flyer= once the deep link is handled.
  useEffect(() => {
    if (deepLinkHandled) writeDeepLink(selectedId)
  }, [selectedId, deepLinkHandled])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), TOAST_MS)
    return () => window.clearTimeout(t)
  }, [toast])

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* isolate keeps pin z-indexes inside the map, so overlays and sheets always draw above pins. */}
      <div className="absolute inset-0 isolate">
        <FlyerMap
          flyers={data.flyers}
          now={data.now}
          origin={origin}
          selectedId={selectedId}
          goingCounts={goingCounts}
          onSelect={setSelectedId}
        />
      </div>
      <h1
        className="pointer-events-none absolute left-4 font-display text-3xl tracking-tight text-volt drop-shadow"
        style={{ top: 'max(16px, env(safe-area-inset-top))' }}
      >
        FLYER
      </h1>
      {data.error && (
        <p className="absolute inset-x-4 top-20 rounded bg-hot px-3 py-2 text-sm text-ink">{data.error}</p>
      )}
      {/* FilterBar */}
      {/* TonightBanner */}
      {selected && (
        <FlyerCard flyer={selected} now={data.now} origin={origin} onClose={() => setSelectedId(null)} />
      )}
      {/* PostFlyerSheet */}
      {/* CrawlPanel */}
      {/* ProfileSheet */}
      {toast && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-0 top-20 z-50 mx-auto w-fit rounded-full bg-paper px-4 py-2 text-sm font-semibold text-ink shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  )
}
