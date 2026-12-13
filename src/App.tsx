import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AuthSheet } from './components/AuthSheet.tsx'
import { nowFor } from './lib/demoClock.ts'
import { InvitePanel } from './components/InvitePanel.tsx'
import { useReferrals } from './state/useReferrals.ts'
import { parseInviteLink, stripInviteParam } from './lib/inviteLinks.ts'
import { isSponsored } from './lib/referralRewards.ts'
import { getBackend, selectSessionBackend, setSessionBackend } from './lib/backend/index.ts'
import type { ReferralSummary } from './lib/types.ts'
import FlyerMap from './components/FlyerMap.tsx'
import { FlyerCard } from './components/FlyerCard.tsx'
import { DiscoveryControls } from './components/DiscoveryControls.tsx'
import { ForYou } from './components/ForYou.tsx'
import { EMPTY_DISCOVERY, narrowFlyers, neighborhoodsFor } from './lib/discovery.ts'
import { DesktopFlyers } from './components/DesktopFlyers.tsx'
import { useDesktop } from './state/useDesktop.ts'
import { FilterBar } from './components/FilterBar.tsx'
import { FriendsSheet } from './components/FriendsSheet.tsx'
import { friendActivity } from './lib/friendActivity.ts'
import { FriendsGoing } from './components/FriendsGoing.tsx'
import { CrawlPanel } from './components/CrawlPanel.tsx'
import { TonightBanner } from './components/TonightBanner.tsx'
import { ProfileSheet } from './components/ProfileSheet.tsx'
import { PostFlyerSheet } from './components/PostFlyerSheet.tsx'
import { Avatar } from './components/Avatar.tsx'
import { stitchNightOut } from './lib/nightStitcher.ts'
import { demoPartnersFor } from './data/demoPartners.ts'
import { CrewPanel } from './components/CrewPanel.tsx'
import { HostingPanel } from './components/HostingPanel.tsx'
import { ClubPreview } from './components/ClubPreview.tsx'
import { offersClub, setClubOffer } from './lib/demoClub.ts'
import { ALEX_ID, BAR_ID, DJ_ID, PAULIE_ID } from './data/demoNight.ts'
import { nearbyEvents } from './lib/nearbyNight.ts'
import { NearbyNight, NearbyButtons } from './components/NearbyNight.tsx'
import { NightStitcherCard } from './components/NightStitcherCard.tsx'
import { NightPlanPanel } from './components/NightPlanPanel.tsx'
import { nightStops } from './lib/nightPlan.ts'
import { useNightPlan } from './state/useNightPlan.ts'
import { offersForFlyer } from './lib/partnerOffers.ts'
import { isActive } from './lib/time.ts'
import { addDemoPaid, confirmBiltPurchase, demoCheckoutEnabled, loadBiltMemberContext, loadDemoPaid, startBiltCheckout } from './lib/bilt.ts'
import type { BiltItemType } from './lib/bilt.ts'
import { DemoCheckoutSheet } from './components/DemoCheckoutSheet.tsx'
import { PassTicket } from './components/PassTicket.tsx'
import type { LngLat } from './lib/geo.ts'
import type { Crawl, CrawlStop, Flyer, Rsvp, Vibe } from './lib/types.ts'
import type { LastEvent } from './state/useFlyerData.ts'
import { WALK_RADIUS_M, applyFilters } from './lib/filters.ts'
import type { FilterId } from './lib/filters.ts'
import { useBookmarks } from './state/useBookmarks.ts'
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

// Bilt sends the browser back with these params after a hosted checkout (plan B1).
function readBiltReturn(): { itemType: BiltItemType; id: string | null; sessionId: string | null } | null {
  const q = new URLSearchParams(window.location.search)
  const claimed = q.get('bilt_claimed')
  if (claimed !== 'drop' && claimed !== 'crawl') return null
  return { itemType: claimed, id: q.get(claimed === 'drop' ? 'flyer' : 'crawl'), sessionId: q.get('sessionId') }
}

// Keep ?flyer= on a drop return, so the F4 deep link opens the card.
function stripBiltReturn(itemType: BiltItemType): void {
  const url = new URL(window.location.href)
  url.searchParams.delete('bilt_claimed')
  url.searchParams.delete('sessionId')
  url.searchParams.delete('orderId')
  if (itemType === 'crawl') url.searchParams.delete('crawl')
  window.history.replaceState(null, '', url)
}

interface DemoCheckout { itemType: BiltItemType; id: string; title: string }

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

// Keyed by occurrence so late invite responses cannot populate another card.
function CardInvite({ flyer, incoming, summary, going, reload, refresh }: {
  flyer: Flyer
  incoming?: string
  summary?: ReferralSummary | null
  going: boolean
  reload(): void
  refresh(): Promise<void>
}) {
  const backend = getBackend()
  const [code, setCode] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [refreshFailed, setRefreshFailed] = useState(false)

  async function act(action: 'invite' | 'accept' | 'add' | 'undo') {
    if (pending || Date.parse(flyer.ends_at) <= nowFor(backend).getTime()) return
    setPending(true)
    setError(null)
    const unavailable = 'Invite unavailable. You can still RSVP normally.'
    try {
      if (action === 'invite') {
        const link = await backend.createInvite(flyer.id)
        if (link) setCode(link)
        else setError(unavailable)
        return
      }
      const result = action === 'accept'
        ? incoming && await backend.acceptInvite(flyer.id, incoming)
        : await backend.simulateGuest?.(flyer.id, action)
      if (result !== 'accepted') {
        setError(result === 'ineligible' ? 'This invite can’t earn points for your account.' : unavailable)
        return
      }
      reload()
      if (action === 'accept') {
        await refresh().catch(() => {
          setRefreshFailed(true)
          setError('RSVP saved. Reload to refresh your status.')
        })
      }
    } catch {
      setError(unavailable)
    } finally {
      setPending(false)
    }
  }

  return <InvitePanel flyer={flyer} summary={summary} mode={backend.mode} going={going}
    accepted={refreshFailed && !going} pending={pending} error={error} code={code}
    onInvite={() => act('invite')} onAccept={incoming ? () => act('accept') : undefined}
    onSimulate={backend.mode === 'local' && !(backend.crew && flyer.id === BAR_ID) ? action => act(action) : undefined} />
}

type LoginTarget = 'post' | 'friends' | { crawlId: string }

export default function App() {
  const [invite, setInvite] = useState(() => parseInviteLink(new URL(window.location.href)))
  useEffect(() => {
    const clean = stripInviteParam(window.location.href)
    if (clean !== window.location.href) window.history.replaceState(null, '', clean)
  }, [])
  const [revision, setRevision] = useState(0)
  const [authOpen, setAuthOpen] = useState(false)
  const [resume, setResume] = useState<LoginTarget>()
  const [base] = useState(getBackend)
  const auth = base.auth
  const [ready, setReady] = useState(!auth)
  const [sessionError, setSessionError] = useState(false)
  useEffect(() => {
    if (!auth) return
    let cancelled = false
    void auth.persona().then(persona => {
      if (cancelled) return
      setSessionBackend(selectSessionBackend(base, persona))
      setReady(true)
    }).catch(() => {
      if (!cancelled) setSessionError(true)
    })
    return () => { cancelled = true }
  }, [auth, base, revision])
  // Remount private views and subscriptions together. Keep the selected flyer in the URL.
  useEffect(() => auth?.onChange(() => {
    if (!authOpen) setResume(undefined)
    setAuthOpen(false)
    setReady(false)
    setSessionError(false)
    setRevision(n => n + 1)
  }), [auth, authOpen])
  if (sessionError) return <button onClick={() => window.location.reload()}>Couldn’t load your account. Retry</button>
  if (!ready) return null
  return (
    <>
      <FlyerSession key={revision} invite={invite} setInvite={setInvite} resume={resume} onLogin={intent => {
        setResume(intent)
        setAuthOpen(true)
      }} />
      {auth && authOpen && <AuthSheet auth={auth} onClose={() => { setAuthOpen(false); setResume(undefined) }} />}
    </>
  )
}

function FlyerSession({ onLogin, invite, setInvite, resume }: {
  resume?: LoginTarget
  onLogin(intent?: LoginTarget): void
  invite: ReturnType<typeof parseInviteLink>
  setInvite(value: null): void
}) {
  const data = useFlyerData()
  const guest = data.me?.id === ''
  const [introReady, setIntroReady] = useState(false)
  const onIntroReady = useCallback(() => setIntroReady(true), [])
  const loading = !data.error && (!data.loaded || !introReady)
  const backend = getBackend()
  const rehearsal = backend.rehearsal
  const { origin, source } = useLocation(rehearsal)
  const [panel, setPanel] = useState<'search' | 'picks' | 'friends' | 'night' | null>(resume === 'friends' ? 'friends' : null)
  const [discovery, setDiscovery] = useState(EMPTY_DISCOVERY)
  const [preferredVibes, setPreferredVibes] = useState(new Set<Vibe>())
  const hasSponsors = data.flyers.some(f => isSponsored(f.id) && isActive(f, data.now))
  if (!hasSponsors && discovery.sponsoredOnly) setDiscovery({ ...discovery, sponsoredOnly: false })
  const searching = Boolean(discovery.sponsoredOnly || discovery.text.trim() || discovery.neighborhood || discovery.vibes.size)
  const [filters, setFilters] = useState<ReadonlySet<FilterId>>(new Set())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [deepLinkHandled, setDeepLinkHandled] = useState(false)
  const [crawlOpen, setCrawlOpen] = useState(typeof resume === 'object')
  const [profileOpen, setProfileOpen] = useState(false)
  const [postMode, setPostMode] = useState<'closed' | 'form' | 'pick'>(resume === 'post' ? 'form' : 'closed')
  const [editing, setEditing] = useState<Flyer>()
  const [hosted, setHosted] = useState<Flyer[] | null>([])
  useEffect(() => {
    if (!profileOpen) return
    let active = true
    void getBackend().listHosted().then(
      rows => { if (active) setHosted(rows) },
      () => { if (active) setHosted(null) },
    )
    return () => { active = false }
  }, [profileOpen, data.flyers])

  function startHosting(flyer?: Flyer) {
    setEditing(flyer)
    setProfileOpen(false)
    setPicked(null)
    setPostMode('form')
  }

  const [picked, setPicked] = useState<LngLat | null>(null)
  const [banner, setBanner] = useState<Banner | null>(null)
  const [seenEvent, setSeenEvent] = useState<LastEvent | null>(null)
  const tonightShownRef = useRef(false)
  const checkoutPending = useRef(false)
  const biltReturnHandledRef = useRef(false)
  // Payment-success flow by default while Bilt staging is locked. ?checkout=live restores the redirect. Read once on mount.
  const [demoCheckoutMode] = useState(() => rehearsal || demoCheckoutEnabled(window.location.search))
  const [demoCheckout, setDemoCheckout] = useState<DemoCheckout | null>(null)
  const owner = rehearsal || backend.auth ? data.me?.id : undefined
  const [passes, setPasses] = useState(() => ({ owner, paid: loadDemoPaid(undefined, owner) }))
  if (passes.owner !== owner) setPasses({ owner, paid: loadDemoPaid(undefined, owner) })
  const demoPaid = passes.paid
  // Settles the claim button's promise when the demo success sheet closes.
  const demoSettle = useRef<{ resolve(): void; reject(e: Error): void } | null>(null)
  // Read once on mount. It never polls the Bilt MCP (60 calls/min limit).
  const [bilt] = useState(loadBiltMemberContext)

  const goingCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of data.rsvps) {
      if (r.status === 'going') counts.set(r.flyer_id, (counts.get(r.flyer_id) ?? 0) + 1)
    }
    return counts
  }, [data.rsvps])

  const neighborGoingIds = useMemo(
    () => new Set(data.rsvps.filter((r) => r.status === 'going' && data.friendIds.includes(r.user_id)).map((r) => r.flyer_id)),
    [data.rsvps, data.friendIds],
  )
  const biltIds = useMemo(() => new Set(data.stops.map((s) => s.flyer_id)), [data.stops])
  // A pass shows on its events only while I am going, so the filter follows the same rule.
  const paidIds = useMemo(
    () => new Set(Object.keys(demoPaid).filter((id) => isGoing(data.rsvps, data.me?.id ?? null, id))),
    [demoPaid, data.rsvps, data.me],
  )
  const visible = useMemo(
    () => narrowFlyers(applyFilters(data.flyers, filters, data.now, origin, neighborGoingIds, biltIds, paidIds), discovery),
    [data.flyers, filters, data.now, origin, neighborGoingIds, biltIds, paidIds, discovery],
  )

  const [nearby, setNearby] = useState<{ id: string, tab: 'before' | 'after' } | null>(null)
  const venue = nearby && data.flyers.find(f => f.id === nearby.id)
  const area = useMemo(() => {
    if (!venue || !nearby) return null
    const choices = nearbyEvents(venue, data.flyers, data.now)[nearby.tab]
    const pins = [venue, ...choices.map(stop => stop.flyer)]
    return { choices, pins, numbers: new Map(pins.map((f, index) => [f.id, index])) }
  }, [venue, nearby, data.flyers, data.now])

  function browseNearby(id: string, tab: 'before' | 'after') {
    setPanel(null)
    setSelectedId(null)
    setNearby({ id, tab })
  }

  const selected = data.flyers.find((f) => f.id === selectedId) ?? null
  const meId = data.me?.id ?? null
  const { savedFlyers, toggleSaved, memoryOnly } = useBookmarks(meId, data.flyers, data.now)
  const selectedGoing = selected !== null && isGoing(data.rsvps, meId, selected.id)

  const nightPlan = useNightPlan(getBackend().mode, meId, data.now, data.flyers)
  const inPlan = panel === 'night'
  const stops = useMemo(
    () => nightStops(nightPlan.plan, data.flyers, data.rsvps, data.users, data.friendIds, meId, data.now, nightPlan.dinnerIds),
    [nightPlan.plan, data.flyers, data.rsvps, data.users, data.friendIds, meId, data.now, nightPlan.dinnerIds],
  )
  const planFlyers = useMemo(() => stops.map(stop => stop.flyer), [stops])
  const selectedOffers = selected ? offersForFlyer(selected, bilt) : []
  const stitched = selected && stitchNightOut(selected, selectedOffers.length ? selectedOffers : demoPartnersFor(selected), data.now, origin)

  useEffect(() => {
    if (deepLinkHandled && invite && invite.flyerId !== selectedId) setInvite(null)
  }, [deepLinkHandled, invite, selectedId, setInvite])
  const incoming = invite?.flyerId === selectedId ? invite?.code : undefined
  const { rows, pending: rewardsPending, reload } = useReferrals(profileOpen ? 'profile' : selectedId, data.rsvps)
  const crew = backend.crew
  const showCrew = crew && selected?.id === BAR_ID && selectedGoing
  // Only Tony's local rehearsal has a crew. Show the pending state before Alex replies.
  const waitingForAlex = crew?.list().filter(row => row.status === 'pending').map(row => row.userId)
  const demoReply = waitingForAlex?.includes(ALEX_ID) && waitingForAlex.includes(PAULIE_ID)
    && isGoing(data.rsvps, meId, BAR_ID)
  useEffect(() => {
    if (!crew || !demoReply) return
    const timer = window.setTimeout(() => {
      try {
        crew.answer(ALEX_ID, true)
      } catch {
        setToast('Could not save the demo reply')
      }
    }, 1800)
    return () => window.clearTimeout(timer)
  }, [crew, demoReply])
  const crewFriends = showCrew ? data.users.filter(user => data.friendIds.includes(user.id)
    && crew.eligible.includes(user.id)) : []
  const invitePanel = !guest && selected && (
    <CardInvite key={selected.id + selected.starts_at} flyer={selected} incoming={incoming}
      summary={rows === null ? null : rows?.find(row => row.flyerId === selected.id && Date.parse(row.startsAt) === Date.parse(selected.starts_at))}
      going={selectedGoing} reload={reload} refresh={data.refresh} />
  )

  const [searchResults, setSearchResults] = useState<LngLat[]>([])
  if (searchResults.length && (selectedId || crawlOpen || postMode !== 'closed' || panel === 'search' || inPlan)) {
    setSearchResults([])
  }
  const desktop = useDesktop()
  const mapOpen = postMode === 'closed' && data.me && !selected && !crawlOpen && !profileOpen && !panel && !area
  const listTrigger = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (!mapOpen || !listTrigger.current) return
    listTrigger.current.focus({ preventScroll: true })
    listTrigger.current = null
  }, [mapOpen])

  const [crawlId, setCrawlId] = useState<string | null>(typeof resume === 'object' ? resume.crawlId : null)
  const crawl = data.crawls.find((c) => c.id === crawlId) ?? data.crawls[0]
  const route = useMemo(() => crawlRoute(crawl, data.stops, data.flyers, data.now), [crawl, data.stops, data.flyers, data.now])
  // Only refit when the itinerary changes, so RSVP updates and the minute tick preserve panning.
  const routeFlyers = inPlan ? planFlyers : route.active
  const routeKey = routeFlyers.map(f => `${f.id}:${f.lng}:${f.lat}`).join(',')
  const routePoints = useMemo<LngLat[]>(
    () => routeFlyers.map((f) => ({ lng: f.lng, lat: f.lat })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routeKey],
  )
  const stopNumbers = useMemo(() => {
    const ids = inPlan ? planFlyers.map(f => f.id) : route.stops.map(s => s.flyer_id)
    return new Map(ids.map((id, i) => [id, i + 1]))
  }, [inPlan, planFlyers, route.stops])
  const crawlJoined = route.active.length > 0 && route.active.every((f) => isGoing(data.rsvps, meId, f.id))
  const selectedStop = selected && data.stops.find((s) => s.flyer_id === selected.id)
  const selectedCrawlTitle = selectedStop && data.crawls.find((c) => c.id === selectedStop.crawl_id)?.title

  const upcoming = useMemo(
    () => data.flyers
      .filter((f) => isActive(f, data.now) && isGoing(data.rsvps, meId, f.id))
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)),
    [data.flyers, data.rsvps, data.now, meId],
  )

  useEffect(() => {
    if (postMode !== 'pick') return
    function cancelPick(event: KeyboardEvent) {
      if (event.key === 'Escape') setPostMode('form')
    }
    window.addEventListener('keydown', cancelPick)
    return () => window.removeEventListener('keydown', cancelPick)
  }, [postMode])

  function openPlan() {
    setNearby(null)
    setSelectedId(null)
    setProfileOpen(false)
    setPanel('night')
  }

  function showFlyer(id: string) {
    const flyer = data.flyers.find((f) => f.id === id)
    setPanel(null)
    setProfileOpen(false)
    setCrawlOpen(false)
    if (!flyer || !isActive(flyer, nowFor(backend))) {
      setToast('That one just ended')
      return
    }
    if (!visible.some((f) => f.id === id)) clearAll()
    setSelectedId(id)
  }

  function clearAll() {
    setSearchResults([])
    setDiscovery(EMPTY_DISCOVERY)
    setFilters(new Set())
  }

  function toggleFilter(id: FilterId): void {
    setSearchResults([])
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

  // Leaves the app for Bilt's hosted page. Rethrows so the button re-enables.
  async function openBiltCheckout(itemType: BiltItemType, id: string, title: string): Promise<void> {
    if (guest) return onLogin(itemType === 'crawl' ? { crawlId: id } : undefined)
    if (checkoutPending.current) throw new Error('Checkout already opening')
    checkoutPending.current = true
    if (demoCheckoutMode) return openDemoCheckout(itemType, id, title)
    try {
      const session = await startBiltCheckout({ itemType, id, title })
      window.location.assign(session.checkoutUrl)
    } catch (e) {
      checkoutPending.current = false
      setToast('Bilt Checkout is unavailable right now')
      throw e
    }
  }

  // Skips Bilt's password-protected hosted page and shows the success state a paid return would reach.
  function openDemoCheckout(itemType: BiltItemType, id: string, title: string): Promise<void> {
    setDemoCheckout({ itemType, id, title })
    return new Promise<void>((resolve, reject) => {
      demoSettle.current = { resolve, reject }
    })
  }

  // Runs the same claim steps as a confirmed Bilt return, then settles the button.
  async function finishDemoCheckout(): Promise<void> {
    const current = demoCheckout
    const settle = demoSettle.current
    demoSettle.current = null
    checkoutPending.current = false
    setDemoCheckout(null)
    if (!current) return
    try {
      if (!await applyBiltClaim(current.itemType, current.id, true)) return settle?.resolve()
      const covered = current.itemType === 'drop'
        ? [current.id]
        : data.stops.filter((s) => s.crawl_id === current.id).map((s) => s.flyer_id)
      const pass = { itemType: current.itemType, itemId: current.id, title: current.title }
      setPasses({ owner, paid: addDemoPaid(demoPaid, covered, pass, undefined, owner) })
      settle?.resolve()
    } catch (e) {
      setToast('Could not save your demo checkout')
      settle?.reject(e instanceof Error ? e : new Error('Demo checkout failed'))
    }
  }

  // Restore Checkout after navigating back from the hosted page.
  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (event.persisted && checkoutPending.current) window.location.reload()
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  // Async confirm, so this cannot adjust state during render like the F4 deep link does.
  const { loaded, setRsvp: saveRsvp, joinCrawl: saveJoinCrawl } = data
  // Latest flyers for the async confirm, so a claim on a drop that ended does not RSVP or toast success.
  const flyersRef = useRef(data.flyers)
  useEffect(() => {
    flyersRef.current = data.flyers
  })
  // Shared by a confirmed Bilt return and a completed simulated checkout.
  const applyBiltClaim = useCallback(async (itemType: BiltItemType, id: string, simulated: boolean): Promise<boolean> => {
    const done = simulated ? 'Payment successful. ' : ''
    if (itemType === 'drop') {
      // On a real return F4 already toasts "That flyer has ended" for an ended drop.
      if (!flyersRef.current.some((f) => f.id === id && isActive(f, nowFor(backend)))) {
        if (simulated) setToast('That one just ended')
        return false
      }
      await saveRsvp(id, 'going')
      setToast(`${done}Drop claimed. You are going`)
      return true
    }
    await saveJoinCrawl(id)
    setCrawlId(id)
    setCrawlOpen(true)
    setToast(`${done}Crawl Pass reserved`)
    return true
  }, [backend, saveRsvp, saveJoinCrawl])
  useEffect(() => {
    if (!loaded || biltReturnHandledRef.current) return
    biltReturnHandledRef.current = true
    const ret = readBiltReturn()
    if (!ret) return
    stripBiltReturn(ret.itemType)
    if (rehearsal) return
    const { itemType, id, sessionId } = ret
    void (async () => {
      try {
        if (!id || !sessionId) throw new Error('Return URL is missing its id or sessionId')
        if (!(await confirmBiltPurchase(sessionId, itemType, id))) {
          setToast('Could not confirm your Bilt Checkout')
          return
        }
        await applyBiltClaim(itemType, id, false)
      } catch (e) {
        console.error('Bilt Checkout confirm failed', e)
        setToast('Could not confirm your Bilt Checkout')
      }
    })()
  }, [loaded, applyBiltClaim, rehearsal])

  function dismissBanner(): void {
    if (banner) storeDismissal(banner.key)
    setBanner(null)
  }

  function tapBanner(): void {
    if (!banner) return
    if (banner.flyerId) {
      showFlyer(banner.flyerId)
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
    if (!data.loaded || data.error || tonightShownRef.current) return
    const t = window.setTimeout(() => {
      tonightShownRef.current = true
      if (wasDismissed('tonight')) return
      const { flyers, now, origin: o } = tonightRef.current
      const k = applyFilters(flyers, new Set<FilterId>(['walk']), now, o).length
      setBanner((cur) => cur ?? { key: 'tonight', message: `Tonight near you: ${k} ${k === 1 ? 'thing' : 'things'} within a 15-min walk`, flyerId: null })
    }, TONIGHT_BANNER_DELAY_MS)
    return () => window.clearTimeout(t)
  }, [data.loaded, data.error])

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
      <div className="absolute inset-0 isolate lg:left-(--rail)" inert={postMode === 'form'}>
        <FlyerMap
          onIntroReady={onIntroReady}
          flyers={area?.pins ?? (inPlan ? planFlyers : visible)}
          now={data.now}
          origin={origin}
          selectedId={selectedId}
          goingCounts={goingCounts}
          sheetKey={`${postMode}-${profileOpen}-${crawlOpen}-${panel}`}
          nearby={!!area}
          searchResults={area?.pins ?? searchResults}
          onSelect={(id) => {
            if (id && !inPlan) {
              setPanel(null)
              setCrawlOpen(false)
              setProfileOpen(false)
            }
            if (id === venue?.id) setNearby(null)
            setSelectedId(id)
          }}
          pickMode={postMode === 'pick'}
          onPick={(point) => {
            setPicked(point)
            setPostMode('form')
          }}
          walkRadiusM={!area && !inPlan && filters.has('walk') ? WALK_RADIUS_M : undefined}
          nightPlan={inPlan}
          route={crawlOpen || (inPlan && !selected) ? routePoints : undefined}
          stopNumbers={area?.numbers ?? (crawlOpen || inPlan ? stopNumbers : undefined)}
        />
      </div>
      <header className="contents lg:absolute lg:left-0 lg:top-0 lg:flex lg:h-[72px] lg:w-(--rail) lg:items-center lg:gap-5 lg:pl-4 lg:pr-6">
        <h1
          aria-label={loading ? 'Loading Flyer' : undefined}
          className={`pointer-events-none absolute left-4 lg:static lg:mr-auto font-display text-3xl tracking-tight text-volt drop-shadow ${loading ? 'flyer-loading' : ''}`}
          style={{ top: 'max(16px, env(safe-area-inset-top))' }}
        >
          FLYER
        </h1>
        {mapOpen && (
          <button
            type="button"
            aria-label="Post a flyer"
            className="absolute bottom-12 right-5 grid size-14 place-items-center rounded-full bg-hot font-display text-4xl text-ink shadow-lg lg:static lg:flex lg:h-10 lg:w-32 lg:justify-center lg:gap-1 lg:text-sm"
            onClick={() => {
              if (guest) return onLogin('post')
              startHosting()
            }}
          >
            <span className="lg:text-xl">+</span><span className="hidden lg:inline">Post a flyer</span>
          </button>
        )}
        {postMode === 'closed' && data.me && (
          <button
            type="button"
            aria-label={guest ? 'Log in' : 'Profile'}
            onClick={() => {
              setSelectedId(null)
              setCrawlOpen(false)
              setPanel(null)
              setNearby(null)
              if (guest) return onLogin()
              setProfileOpen(true)
            }}
            className="absolute right-4 lg:static rounded-full ring-2 ring-volt"
            style={{ top: 'max(16px, env(safe-area-inset-top))' }}
          >
            {guest ? <span className="block rounded-full bg-ink px-4 py-2 font-display text-volt">Log in</span> : <Avatar user={data.me} size={32} />}
          </button>
        )}
      </header>
      {data.error && (
        <div role="alert" className="absolute inset-x-4 top-1/2 flex justify-center">
          <button
            type="button"
            className="min-h-12 rounded-full bg-hot px-5 font-display text-sm text-ink shadow-lg"
            onClick={() => window.location.reload()}
          >
            Can't reach Flyer — retry
          </button>
        </div>
      )}
      <div className={`contents lg:absolute lg:top-[72px] lg:bottom-0 lg:left-0 ${mapOpen ? 'lg:flex' : 'lg:hidden'} lg:w-(--rail) lg:flex-col lg:overflow-y-auto lg:border-r lg:border-paper/15`}>
        {mapOpen && (
          <nav aria-label="Discover" className="absolute bottom-12 left-3 flex max-w-[calc(100%-100px)] gap-0.5 rounded-full border border-paper/30 bg-ink p-1 text-xs font-bold shadow-xl lg:static lg:mx-4 lg:mb-3 lg:max-w-none lg:shrink-0 lg:justify-between lg:text-sm lg:[&>button]:flex-1 lg:[&>button]:justify-center lg:[&>button:not(.bg-volt)]:hover:bg-paper/10">
            <button type="button" onClick={() => setPanel('search')}
              className={`flex min-h-11 items-center gap-1 rounded-full px-2.5 ${searching ? 'bg-volt text-ink' : 'text-paper'}`}>
              <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" fill="none">
                <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
              </svg>
              Search
            </button>
            <button type="button" onClick={() => setPanel('picks')} className="min-h-11 whitespace-nowrap rounded-full px-2.5 text-volt">
              <span aria-hidden="true">✦ </span>For You
            </button>
            <button type="button" onClick={() => guest ? onLogin('friends') : setPanel('friends')} className="flex min-h-11 items-center gap-1 rounded-full px-2.5">
              <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none">
                <circle cx="9" cy="8" r="4" /><path d="M2 21v-2a7 5 0 0 1 14 0v2M16 4a4 4 0 0 1 0 8m2 3q4 1 4 6" />
              </svg>
              Friends
            </button>
          </nav>
        )}
        {mapOpen && stops.length > 0 && (
          <button
            type="button"
            onClick={openPlan}
            className="absolute top-4 right-16 flex min-h-10 items-center justify-between gap-2 rounded-full bg-volt px-3 font-display text-xs text-ink lg:static lg:mx-4 lg:mb-3 lg:shrink-0 lg:rounded-lg lg:text-sm"
          >
            Tonight's plan <span>{stops.length} →</span>
          </button>
        )}
        {postMode === 'closed' && !area && !inPlan && data.loaded && !data.error && (
          <FilterBar
            active={filters}
            onToggle={toggleFilter}
            count={visible.length}
            source={source}
            signedInDemo={!!backend.auth && !!rehearsal}
            hasCrawls={crawl !== undefined}
            onOpenCrawls={() => {
              setSelectedId(null)
              setProfileOpen(false)
              setPanel(null)
              setCrawlOpen(true)
            }}
          />
        )}
        {desktop && visible.length > 0 && (
          <div className="flex min-h-36 flex-1 flex-col">
            <DesktopFlyers
              flyers={visible}
              now={data.now}
              origin={origin}
              onSelect={(id, button) => {
                listTrigger.current = button
                showFlyer(id)
              }}
            />
          </div>
        )}
        {mapOpen && visible.length === 0 && (
          <div
            role="status"
            className="absolute inset-x-4 top-1/2 lg:static lg:translate-y-0 lg:my-auto mx-auto flex w-fit max-w-[calc(100%-32px)] -translate-y-1/2 flex-col items-center rounded-2xl bg-ink/95 px-4 py-3 text-center shadow-lg"
          >
            <p className="font-display text-sm">
              {!filters.size && !searching ? 'No flyers nearby yet' : 'No flyers match your filters'}
            </p>
            {(filters.size > 0 || searching) && (
              <button type="button" className="mt-2 min-h-11 rounded-full bg-volt px-4 text-sm font-bold text-ink" onClick={clearAll}>
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>
      {mapOpen && banner && <TonightBanner message={banner.message} bilt={bilt} onTap={tapBanner} onDismiss={dismissBanner} />}
      {nearby && venue && area && !selected && (
        <NearbyNight anchor={venue} tab={nearby.tab} choices={area.choices}
          memoryOnly={nightPlan.dinnerMemoryOnly} dinnerIds={nightPlan.dinnerIds}
          rsvps={data.rsvps} friendIds={data.friendIds} onDinner={nightPlan.toggleDinner}
          onSelect={setSelectedId} onPlan={openPlan} onBrowse={tab => browseNearby(venue.id, tab)}
          onBack={() => { setNearby(null); setSelectedId(venue.id) }} />
      )}
      {selected && (
        <FlyerCard
          key={selected.id}
          flyer={selected}
          offers={selectedOffers}
          nightSlot={!rehearsal && stitched && (
            <NightStitcherCard night={stitched} planned={nightPlan.isPlanned(selected.id)} going={selectedGoing}
              onAction={guest ? () => onLogin() : selectedGoing ? openPlan : () => nightPlan.togglePlan(stitched, selected.ends_at)} />
          )}
          saved={savedFlyers.some((f) => f.id === selected.id)}
          onToggleSaved={guest ? () => onLogin() : () => toggleSaved(selected)}
          memoryOnly={memoryOnly}
          now={data.now}
          origin={venue ?? origin}
          onClose={() => setSelectedId(null)}
          onClaimDrop={selectedGoing ? undefined : () => openBiltCheckout('drop', selected.id, selected.title)}
          inviteSlot={incoming ? undefined : invitePanel}
          rsvpSlot={
            <>
            {incoming && (guest
              ? <button type="button" className="mb-3 min-h-11 w-full rounded-lg bg-ink font-display text-volt" onClick={() => onLogin()}>Log in to accept invite</button>
              : invitePanel)}
            {selectedCrawlTitle && <p className="mb-2 font-hand text-hot">Part of {selectedCrawlTitle}</p>}
            {selectedGoing && demoPaid[selected.id] && <PassTicket {...demoPaid[selected.id]} />}
            {nearby?.tab === 'before' && selected.vibe === 'food' && !nightPlan.dinnerIds.includes(selected.id) && (
              <button type="button" className="min-h-11 rounded-lg bg-volt px-3 font-bold"
                onClick={() => nightPlan.toggleDinner(selected)}>Add to my night</button>
            )}
            {nightPlan.dinnerIds.includes(selected.id) && (
              <button type="button" className="mb-2 min-h-11 w-full rounded-lg bg-ink font-bold text-volt"
                onClick={() => nightPlan.toggleDinner(selected)}>Remove dinner from my night</button>
            )}
            {selectedGoing && selected.boosted && (
              <NearbyButtons onBrowse={tab => browseNearby(selected.id, tab)} onPlan={openPlan} />
            )}
            <FriendsGoing
              key={selected.id}
              flyerId={selected.id}
              rsvps={data.rsvps}
              users={data.users}
              friendIds={data.friendIds}
              showFriendCount={rehearsal}
              hideRsvp={rehearsal && selected.boosted && !selectedGoing}
              meId={meId}
              onToggle={() => guest ? onLogin() : toggleGoing(selected.id, selectedGoing)}
            />
            {rehearsal && offersClub(selected, data.now) && <ClubPreview owner={selected.created_by === meId} />}
            {showCrew && <CrewPanel friends={crewFriends} rows={crew.list()}
              onInvite={async ids => { crew.invite(ids); await data.refresh() }}
              onAnswer={async (id, accept) => { crew.answer(id, accept); await data.refresh(); reload() }} />}
            </>
          }
        />
      )}
      {inPlan && !selected && (
        <NightPlanPanel
          stops={stops.map(stop => {
            if (rehearsal || stop.night || nightPlan.dinnerIds.includes(stop.flyer.id)) return stop
            const offers = offersForFlyer(stop.flyer, bilt)
            const night = stitchNightOut(stop.flyer, offers.length ? offers : demoPartnersFor(stop.flyer), data.now, origin)
            return { ...stop, night }
          })}
          now={data.now}
          onSelect={setSelectedId}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'friends' && (
        <FriendsSheet
          rows={friendActivity(data.flyers, data.friendIds, meId, data.rsvps, data.now)}
          flyers={data.flyers}
          users={data.users}
          now={data.now}
          onClose={() => setPanel(null)}
          onSelect={showFlyer}
        />
      )}
      {panel === 'search' && (
        <DiscoveryControls
          query={discovery}
          hasSponsors={hasSponsors}
          neighborhoods={neighborhoodsFor(data.flyers)}
          count={visible.length}
          onChange={setDiscovery}
          onReset={clearAll}
          onClose={() => {
            if (searching && visible.length) setSearchResults(visible.map(({ lng, lat }) => ({ lng, lat })))
            setPanel(null)
          }}
        />
      )}
      {panel === 'picks' && (
        <ForYou
          flyers={visible}
          preferredVibes={preferredVibes}
          onVibesChange={setPreferredVibes}
          neighborGoingIds={neighborGoingIds}
          origin={origin}
          source={source}
          onClose={() => setPanel(null)}
          onSelect={showFlyer}
        />
      )}
      {postMode !== 'closed' && (
        <div hidden={postMode === 'pick'}>
          <PostFlyerSheet
            rehearsalAt={backend.rehearsalAt}
            initial={editing}
            canOfferClub={rehearsal && meId === DJ_ID}
            clubEnabled={editing && offersClub(editing, data.now)}
            origin={origin}
            picked={picked}
            onStartPick={() => setPostMode('pick')}
            onClose={() => setPostMode('closed')}
            onSubmit={async (input, photo, offerClub) => {
              const created = editing
                ? await getBackend().editFlyer(editing.id, input, photo)
                : await data.createFlyer(input, photo)
              if (rehearsal && meId === DJ_ID && offerClub !== undefined) {
                try {
                  setClubOffer(created, meId, offerClub)
                } catch {
                  setToast('Event saved. Could not save the club offer.')
                }
              }
              if (editing) {
                await data.refresh().catch(() => setToast('Event saved. Refresh to see your changes.'))
                setEditing(undefined)
                setPostMode('closed')
                setProfileOpen(true)
                return
              }
              if (!narrowFlyers(applyFilters([created], filters, nowFor(backend), origin, neighborGoingIds, biltIds, paidIds), discovery).length) {
                clearAll()
              }
              setPostMode('closed')
              setSelectedId(created.id)
            }}
          />
        </div>
      )}
      {postMode === 'pick' && (
        <div className="absolute inset-x-0 bottom-12 lg:bottom-auto lg:top-24 lg:right-auto lg:w-(--rail) lg:justify-center mx-auto flex w-fit items-center gap-3 rounded-full bg-ink px-4 py-3 text-sm shadow-lg">
          {desktop ? 'Click' : 'Tap'} where it's happening
          <button type="button" className="font-bold text-volt" onClick={() => setPostMode('form')}>Cancel</button>
        </div>
      )}
      {crawlOpen && crawl && (
        <CrawlPanel
          key={crawl.id}
          crawl={crawl}
          crawls={data.crawls}
          onChangeCrawl={setCrawlId}
          stops={route.stops}
          flyers={data.flyers}
          now={data.now}
          joined={crawlJoined}
          onJoin={async () => guest ? onLogin({ crawlId: crawl.id }) : joinCrawl(crawl.id)}
          onReservePass={() => openBiltCheckout('crawl', crawl.id, crawl.title)}
          onSelectStop={showFlyer}
          onClose={() => setCrawlOpen(false)}
        />
      )}
      {profileOpen && data.me && (
        <ProfileSheet
          hosting={<>
            {hosted === null && <p role="alert">Couldn’t load your full event history.</p>}
            <HostingPanel flyers={hosted ?? data.flyers} meId={data.me.id} now={data.now} users={data.users}
              rsvps={data.rsvps} onHost={() => startHosting()} onEdit={startHosting} onSelect={showFlyer} />
            {rehearsal && meId === DJ_ID && <ClubPreview owner />}
          </>}
          referrals={rewardsPending ? undefined : rows}
          now={data.now}
          me={data.me}
          streak={data.streak}
          nightsOut={data.nightsOut}
          planCount={stops.length}
          onOpenPlan={openPlan}
          upcoming={upcoming}
          savedFlyers={savedFlyers}
          memoryOnly={memoryOnly}
          onSelectSaved={showFlyer}
          goingFlyers={data.visits.filter(visit => Date.parse(visit.starts_at) <= data.now.getTime())}
          bilt={bilt}
          onLogout={backend.auth && (async () => {
            try {
              if (await backend.auth?.isAnonymous() && !window.confirm(
                'This guest profile has no login. Logging out permanently loses access to its bookings, membership and history. Log out anyway?',
              )) return
              await backend.auth?.signOut()
            } catch {
              setToast('Could not log out. Try again.')
            }
          })}
          onRename={data.setDisplayName}
          onClose={() => setProfileOpen(false)}
        />
      )}
      {demoCheckout && (
        <DemoCheckoutSheet
          itemType={demoCheckout.itemType}
          itemId={demoCheckout.id}
          title={demoCheckout.title}
          onContinue={() => void finishDemoCheckout()}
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
