import { useEffect, useMemo, useRef, useState } from 'react'
import FlyerMap from './components/FlyerMap.tsx'
import { FlyerCard } from './components/FlyerCard.tsx'
import { FilterBar } from './components/FilterBar.tsx'
import { FriendsGoing } from './components/FriendsGoing.tsx'
import { CrawlPanel } from './components/CrawlPanel.tsx'
import { TonightBanner } from './components/TonightBanner.tsx'
import { ProfileSheet } from './components/ProfileSheet.tsx'
import { Avatar } from './components/Avatar.tsx'
import { isActive } from './lib/time.ts'
import type { LngLat } from './lib/geo.ts'
import type { Crawl, CrawlStop, Flyer, Rsvp } from './lib/types.ts'
import type { LastEvent } from './state/useFlyerData.ts'
import { WALK_RADIUS_M, applyFilters } from './lib/filters.ts'
import type { FilterId } from './lib/filters.ts'
import { useFlyerData } from './state/useFlyerData.ts'
import { useLocation } from './state/useLocation.ts'

const TOAST_MS = 2500
const TONIGHT_BANNER_DELAY_MS = 2500
const BANNER_KEY_PREFIX = 'flyer:banner:'

interface Banner { key: string; message: string; flyerId: string | null }

// sessionStorage can throw when storage is blocked (private mode). Dismissals then last only this render tree.
function wasDismissed(key: string): boolean {
  try {
    return sessionStorage.getItem(BANNER_KEY_PREFIX + key) !== null
  } catch {
    return false
  }
}

function storeDismissal(key: string): void {
  try {
    sessionStorage.setItem(BANNER_KEY_PREFIX + key, '1')
  } catch {
    // Storage blocked: the banner may show again on reload, which is harmless.
  }
}

function friendBanner(ev: LastEvent, users: { id: string; name: string }[], flyers: Flyer[]): Banner | null {
  const friend = users.find((u) => u.id === ev.userId)
  const flyer = flyers.find((f) => f.id === ev.flyerId)
  if (!friend || !flyer) return null
  const key = `${ev.kind}:${ev.userId}:${ev.flyerId}`
  if (wasDismissed(key)) return null
  const message = ev.kind === 'friend-going'
    ? `${friend.name} just said they're going to ${flyer.title}`
    : `${friend.name} just dropped a flyer: ${flyer.title}`
  return { key, message, flyerId: flyer.id }
}

function isGoing(rsvps: Rsvp[], meId: string | null, flyerId: string): boolean {
  return rsvps.some((r) => r.flyer_id === flyerId && r.user_id === meId && r.status === 'going')
}

// Stops of one crawl in route order, with the active ones resolved to their flyers.
function crawlRoute(crawl: Crawl | undefined, stops: CrawlStop[], flyers: Flyer[], now: Date): { stops: CrawlStop[]; active: Flyer[] } {
  if (!crawl) return { stops: [], active: [] }
  const mine = stops.filter((s) => s.crawl_id === crawl.id).sort((a, b) => a.position - b.position)
  const byId = new Map(flyers.map((f) => [f.id, f]))
  const active = mine.map((s) => byId.get(s.flyer_id)).filter((f): f is Flyer => f !== undefined && isActive(f, now))
  return { stops: mine, active }
}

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
  const { origin, source } = useLocation()
  const [filters, setFilters] = useState<ReadonlySet<FilterId>>(new Set())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [deepLinkHandled, setDeepLinkHandled] = useState(false)
  const [crawlOpen, setCrawlOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [banner, setBanner] = useState<Banner | null>(null)
  const [seenEvent, setSeenEvent] = useState<LastEvent | null>(null)
  const tonightShownRef = useRef(false)

  const goingCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of data.rsvps) {
      if (r.status === 'going') counts.set(r.flyer_id, (counts.get(r.flyer_id) ?? 0) + 1)
    }
    return counts
  }, [data.rsvps])

  const visible = useMemo(() => applyFilters(data.flyers, filters, data.now, origin), [data.flyers, filters, data.now, origin])

  const selected = data.flyers.find((f) => f.id === selectedId) ?? null
  const meId = data.me?.id ?? null
  const selectedGoing = selected !== null && isGoing(data.rsvps, meId, selected.id)

  const crawl = data.crawls[0]
  const route = useMemo(() => crawlRoute(crawl, data.stops, data.flyers, data.now), [crawl, data.stops, data.flyers, data.now])
  // Key the map route on stop ids, so the 60 s tick does not re-fit the map while the user pans.
  const routeKey = route.active.map((f) => f.id).join(',')
  const routePoints = useMemo<LngLat[]>(
    () => route.active.map((f) => ({ lng: f.lng, lat: f.lat })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routeKey],
  )
  const stopNumbers = useMemo(() => new Map(route.stops.map((s, i) => [s.flyer_id, i + 1])), [route.stops])
  const crawlJoined = route.active.length > 0 && route.active.every((f) => isGoing(data.rsvps, meId, f.id))
  const selectedCrawlTitle = crawl && selected && route.stops.some((s) => s.flyer_id === selected.id) ? crawl.title : null

  const upcoming = useMemo(
    () => data.flyers
      .filter((f) => isActive(f, data.now) && isGoing(data.rsvps, meId, f.id))
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)),
    [data.flyers, data.rsvps, data.now, meId],
  )

  function toggleFilter(id: FilterId): void {
    setFilters((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // setRsvp has already rolled back its optimistic row when it throws.
  async function toggleGoing(flyerId: string, going: boolean): Promise<void> {
    try {
      await data.setRsvp(flyerId, going ? null : 'going')
    } catch {
      setToast('Could not save your RSVP')
    }
  }

  async function joinCrawl(crawlId: string): Promise<void> {
    try {
      await data.joinCrawl(crawlId)
    } catch {
      setToast('Could not join the crawl')
    }
  }

  function dismissBanner(): void {
    if (banner) storeDismissal(banner.key)
    setBanner(null)
  }

  function tapBanner(): void {
    if (!banner) return
    if (banner.flyerId) {
      setCrawlOpen(false)
      setProfileOpen(false)
      setSelectedId(banner.flyerId)
    } else {
      setFilters((prev) => new Set([...prev, 'walk']))
    }
    dismissBanner()
  }

  // A friend event replaces any banner, so only one shows at a time.
  if (data.lastEvent !== seenEvent) {
    setSeenEvent(data.lastEvent)
    const next = data.lastEvent ? friendBanner(data.lastEvent, data.users, data.flyers) : null
    if (next) setBanner(next)
  }

  // Latest values for the one-shot tonight timer, so it does not restart on every data change.
  const tonightRef = useRef({ flyers: data.flyers, now: data.now, origin })
  useEffect(() => {
    tonightRef.current = { flyers: data.flyers, now: data.now, origin }
  })
  useEffect(() => {
    if (!data.loaded || tonightShownRef.current) return
    const t = window.setTimeout(() => {
      tonightShownRef.current = true
      if (wasDismissed('tonight')) return
      const { flyers, now, origin: o } = tonightRef.current
      const k = applyFilters(flyers, new Set<FilterId>(['walk']), now, o).length
      setBanner((cur) => cur ?? { key: 'tonight', message: `Tonight near you: ${k} things within a 15-min walk`, flyerId: null })
    }, TONIGHT_BANNER_DELAY_MS)
    return () => window.clearTimeout(t)
  }, [data.loaded])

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
          flyers={visible}
          now={data.now}
          origin={origin}
          selectedId={selectedId}
          goingCounts={goingCounts}
          onSelect={setSelectedId}
          walkRadiusM={filters.has('walk') ? WALK_RADIUS_M : undefined}
          route={crawlOpen ? routePoints : undefined}
          stopNumbers={crawlOpen ? stopNumbers : undefined}
        />
      </div>
      <h1
        className="pointer-events-none absolute left-4 font-display text-3xl tracking-tight text-volt drop-shadow"
        style={{ top: 'max(16px, env(safe-area-inset-top))' }}
      >
        FLYER
      </h1>
      {data.error && (
        <p className="absolute inset-x-4 top-40 rounded bg-hot px-3 py-2 text-sm text-ink">{data.error}</p>
      )}
      <FilterBar
        active={filters}
        onToggle={toggleFilter}
        count={visible.length}
        source={source}
        hasCrawls={crawl !== undefined}
        onOpenCrawls={() => {
          setSelectedId(null)
          setProfileOpen(false)
          setCrawlOpen(true)
        }}
      />
      {data.me && (
        <button
          type="button"
          aria-label="Profile"
          onClick={() => {
            setSelectedId(null)
            setCrawlOpen(false)
            setProfileOpen(true)
          }}
          className="absolute right-4 rounded-full ring-2 ring-volt"
          style={{ top: 'max(16px, env(safe-area-inset-top))' }}
        >
          <Avatar user={data.me} size={32} />
        </button>
      )}
      {banner && <TonightBanner message={banner.message} onTap={tapBanner} onDismiss={dismissBanner} />}
      {selected && (
        <FlyerCard
          flyer={selected}
          now={data.now}
          origin={origin}
          onClose={() => setSelectedId(null)}
          rsvpSlot={
            <>
            {selectedCrawlTitle && <p className="mb-2 font-hand text-hot">Part of {selectedCrawlTitle}</p>}
            <FriendsGoing
              key={selected.id}
              flyerId={selected.id}
              rsvps={data.rsvps}
              users={data.users}
              friendIds={data.friendIds}
              meId={meId}
              onToggle={() => toggleGoing(selected.id, selectedGoing)}
            />
            </>
          }
        />
      )}
      {/* PostFlyerSheet */}
      {crawlOpen && crawl && (
        <CrawlPanel
          crawl={crawl}
          stops={route.stops}
          flyers={data.flyers}
          now={data.now}
          joined={crawlJoined}
          onJoin={() => joinCrawl(crawl.id)}
          onSelectStop={(id) => {
            setCrawlOpen(false)
            setSelectedId(id)
          }}
          onClose={() => setCrawlOpen(false)}
        />
      )}
      {profileOpen && data.me && (
        <ProfileSheet
          me={data.me}
          streak={data.streak}
          nightsOut={data.nightsOut}
          upcoming={upcoming}
          onRename={data.setDisplayName}
          onClose={() => setProfileOpen(false)}
        />
      )}
      {toast && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-0 top-40 z-50 mx-auto w-fit rounded-full bg-paper px-4 py-2 text-sm font-semibold text-ink shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  )
}
