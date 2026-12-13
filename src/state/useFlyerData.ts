import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { nowFor } from '../lib/demoClock.ts'
import { getBackend } from '../lib/backend/index.ts'
import type { Backend, BackendEvent } from '../lib/backend/index.ts'
import type { GoingVisit } from '../lib/backend/types.ts'
import { computeStreak } from '../lib/streak.ts'
import { isActive, nightKey } from '../lib/time.ts'
import type { Crawl, CrawlStop, Flyer, NewFlyer, Rsvp, RsvpStatus, User } from '../lib/types.ts'

export type LastEvent =
  | { kind: 'friend-going'; userId: string; flyerId: string }
  | { kind: 'friend-posted'; userId: string; flyerId: string }

export interface FlyerData {
  loaded: boolean
  me: User | null
  users: User[]
  friendIds: string[]
  flyers: Flyer[]
  rsvps: Rsvp[]
  crawls: Crawl[]
  stops: CrawlStop[]
  streak: number
  nightsOut: number
  visits: GoingVisit[]
  now: Date
  error: string | null
  refresh(): Promise<void>
  setRsvp(flyerId: string, status: RsvpStatus | null): Promise<void>
  createFlyer(input: NewFlyer, photo?: File): Promise<Flyer>
  joinCrawl(crawlId: string): Promise<void>
  setDisplayName(name: string): Promise<void>
  lastEvent: LastEvent | null
}

const TICK_MS = 60_000

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'Could not load data'
}

function findFriendGoing(oldR: Rsvp[], newR: Rsvp[], friends: string[]): LastEvent | null {
  const seen = new Set(oldR.filter((r) => r.status === 'going').map((r) => `${r.user_id}:${r.flyer_id}`))
  const hit = newR.find(
    (r) => r.status === 'going' && friends.includes(r.user_id) && !seen.has(`${r.user_id}:${r.flyer_id}`),
  )
  return hit ? { kind: 'friend-going', userId: hit.user_id, flyerId: hit.flyer_id } : null
}

function findFriendPosted(oldF: Flyer[], newF: Flyer[], friends: string[]): LastEvent | null {
  const seen = new Set(oldF.map((f) => f.id))
  const hit = newF.find((f) => !seen.has(f.id) && f.created_by !== null && friends.includes(f.created_by))
  return hit && hit.created_by ? { kind: 'friend-posted', userId: hit.created_by, flyerId: hit.id } : null
}

// Subscription events cannot reject into the void, so log and keep the old state.
function logRefetchError(e: unknown): void {
  console.error('Flyer refetch failed', e)
}

export function useFlyerData(): FlyerData {
  const backend = useMemo<Backend>(() => getBackend(), [])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [me, setMe] = useState<User | null>(null)
  const [users, setUsers] = useState<User[]>([])
  const [friendIds, setFriendIds] = useState<string[]>([])
  const [allFlyers, setAllFlyers] = useState<Flyer[]>([])
  const [rsvps, setRsvps] = useState<Rsvp[]>([])
  const [crawls, setCrawls] = useState<Crawl[]>([])
  const [stops, setStops] = useState<CrawlStop[]>([])
  const [visits, setVisits] = useState<GoingVisit[]>([])
  const [now, setNow] = useState(() => nowFor(backend))
  const [lastEvent, setLastEvent] = useState<LastEvent | null>(null)

  // Refs mirror state so the subscribe callback never reads stale values.
  const friendIdsRef = useRef<string[]>([])
  const rsvpsRef = useRef<Rsvp[]>([])
  const flyersRef = useRef<Flyer[]>([])
  const loadedRef = useRef(false)
  const aliveRef = useRef(true)

  const applyRsvps = useCallback((next: Rsvp[], emit: boolean) => {
    if (emit) {
      const ev = findFriendGoing(rsvpsRef.current, next, friendIdsRef.current)
      if (ev) setLastEvent(ev)
    }
    rsvpsRef.current = next
    setRsvps(next)
  }, [])

  const applyFlyers = useCallback((next: Flyer[], emit: boolean) => {
    if (emit) {
      const ev = findFriendPosted(flyersRef.current, next, friendIdsRef.current)
      if (ev) setLastEvent(ev)
    }
    flyersRef.current = next
    setAllFlyers(next)
  }, [])

  const fetchRsvps = useCallback(async () => {
    const [r, history] = await Promise.all([backend.listRsvps(), backend.listMyGoingVisits()])
    if (!aliveRef.current) return
    applyRsvps(r, loadedRef.current)
    setVisits(history)
  }, [backend, applyRsvps])

  const fetchFlyers = useCallback(async () => {
    const f = await backend.listActiveFlyers(nowFor(backend))
    if (aliveRef.current) applyFlyers(f, loadedRef.current)
  }, [backend, applyFlyers])

  const fetchCrawls = useCallback(async () => {
    const c = await backend.listCrawls()
    if (!aliveRef.current) return
    setCrawls(c.crawls)
    setStops(c.stops)
  }, [backend])

  const loadAll = useCallback(async (isCancelled: () => boolean) => {
    const [m, u, fr, f, r, history, c] = await Promise.all([
      backend.me(),
      backend.listUsers(),
      backend.listFriendIds(),
      backend.listActiveFlyers(nowFor(backend)),
      backend.listRsvps(),
      backend.listMyGoingVisits(),
      backend.listCrawls(),
    ])
    if (isCancelled()) return
    friendIdsRef.current = fr
    flyersRef.current = f
    rsvpsRef.current = r
    setMe(m)
    setUsers(u)
    setFriendIds(fr)
    setAllFlyers(f)
    setRsvps(r)
    setVisits(history)
    setCrawls(c.crawls)
    setStops(c.stops)
  }, [backend])

  useEffect(() => {
    // Local flag per effect run, so a StrictMode first run cannot apply its load.
    let cancelled = false
    aliveRef.current = true
    // Events that arrive before the first load ends set this flag, then one refetch runs.
    let missedEvent = false
    const initialLoad = async (): Promise<void> => {
      try {
        await loadAll(() => cancelled)
      } catch (e) {
        if (!cancelled) setError(errorMessage(e))
      }
      if (cancelled) return
      loadedRef.current = true
      setLoaded(true)
      if (!missedEvent) return
      Promise.all([fetchRsvps(), fetchFlyers(), fetchCrawls()]).catch(logRefetchError)
    }
    initialLoad().catch(logRefetchError)
    const onEvent = (e: BackendEvent): void => {
      if (cancelled) return
      if (!loadedRef.current) {
        missedEvent = true
        return
      }
      const run = e.kind === 'rsvps' ? fetchRsvps : e.kind === 'flyers' ? fetchFlyers : fetchCrawls
      run().catch(logRefetchError)
    }
    const unsubscribe = backend.subscribe(onEvent)
    const timer = setInterval(() => setNow(nowFor(backend)), TICK_MS)
    return () => {
      cancelled = true
      aliveRef.current = false
      loadedRef.current = false
      unsubscribe()
      clearInterval(timer)
    }
  }, [backend, loadAll, fetchRsvps, fetchFlyers, fetchCrawls])

  const refresh = useCallback(async () => {
    await Promise.all([fetchRsvps(), fetchFlyers(), fetchCrawls()])
  }, [fetchRsvps, fetchFlyers, fetchCrawls])

  const replaceMine = useCallback((isMine: (r: Rsvp) => boolean, rows: Rsvp[]) => {
    const next = [...rsvpsRef.current.filter((r) => !isMine(r)), ...rows]
    rsvpsRef.current = next
    if (aliveRef.current) setRsvps(next)
  }, [])

  const setRsvp = useCallback(
    async (flyerId: string, status: RsvpStatus | null) => {
      const myId = me?.id
      if (!myId) throw new Error('Not signed in')
      const prevRow = rsvpsRef.current.find((r) => r.user_id === myId && r.flyer_id === flyerId)
      const isMine = (r: Rsvp): boolean => r.user_id === myId && r.flyer_id === flyerId
      const optimistic: Rsvp[] = status
        ? [{ user_id: myId, flyer_id: flyerId, status, created_at: nowFor(backend).toISOString() }]
        : []
      // The friend diff is skipped because only my row changes.
      replaceMine(isMine, optimistic)
      try {
        await backend.setRsvp(flyerId, status)
      } catch (e) {
        // Restore only this row, so other pending or fetched rows stay.
        replaceMine(isMine, prevRow ? [prevRow] : [])
        throw e
      }
      try {
        const history = await backend.listMyGoingVisits()
        if (aliveRef.current) setVisits(history)
      } catch (e) {
        // The RSVP is saved. A failed streak refresh must not undo it; the next event refetches.
        console.error('Streak refresh failed', e)
      }
    },
    [backend, me, replaceMine],
  )

  const createFlyer = useCallback(
    async (input: NewFlyer, photo?: File) => {
      const created = await backend.createFlyer(input, photo)
      await fetchFlyers()
      // A “Now” post starts after the last minute tick. Show it in the live filter immediately.
      setNow(nowFor(backend))
      return created
    },
    [backend, fetchFlyers],
  )

  const joinCrawl = useCallback(
    async (crawlId: string) => {
      await backend.joinCrawl(crawlId)
      await Promise.all([fetchCrawls(), fetchRsvps()])
    },
    [backend, fetchCrawls, fetchRsvps],
  )

  const setDisplayName = useCallback(
    async (name: string) => {
      const updated = await backend.setDisplayName(name)
      setMe(updated)
      setUsers((list) => list.map((u) => (u.id === updated.id ? updated : u)))
    },
    [backend],
  )

  const flyers = useMemo(() => allFlyers.filter((f) => isActive(f, now)), [allFlyers, now])
  const goingNights = useMemo(() => visits.map(visit => nightKey(new Date(visit.starts_at))), [visits])
  const streak = useMemo(() => computeStreak(goingNights, now), [goingNights, now])
  const nightsOut = useMemo(() => new Set(goingNights).size, [goingNights])

  return {
    loaded, me, users, friendIds, flyers, rsvps, crawls, stops, streak, nightsOut, visits,
    now, error, refresh, setRsvp, createFlyer, joinCrawl, setDisplayName, lastEvent,
  }
}
