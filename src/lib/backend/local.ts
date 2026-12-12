// Local backend: seed data in a closure, with my own changes saved to localStorage.
import { buildSeedData, DEMO_ME_ID } from '../../data/seed.ts'
import { WALK_RADIUS_M } from '../filters.ts'
import { distanceMeters, FALLBACK_LOCATION } from '../geo.ts'
import { isActive, nightKey } from '../time.ts'
import type { Flyer, NewFlyer, Rsvp, RsvpStatus, User } from '../types.ts'
import type { Backend, BackendEvent } from './types.ts'

const STORAGE_KEY = 'flyer:local:v1'
const ACTIVITY_INTERVAL_MS = 20_000

interface Saved {
  name: string | null
  flyers: Flyer[]
  rsvps: Rsvp[]
}

function readSaved(): Saved {
  const empty: Saved = { name: null, flyers: [], rsvps: [] }
  if (typeof localStorage === 'undefined') return empty
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return empty
    const data = JSON.parse(raw) as Partial<Saved>
    const flyers = (data.flyers ?? []).map((f) =>
      // A blob: URL dies with the page, so drop it to avoid a broken image.
      f.image_url?.startsWith('blob:') ? { ...f, image_url: null } : f,
    )
    return { name: data.name ?? null, flyers, rsvps: data.rsvps ?? [] }
  } catch {
    return empty // Corrupt saved data: start clean.
  }
}

function writeSaved(saved: Saved): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
  } catch {
    // Quota or private mode: the session keeps working, only persistence is lost.
  }
}

export function createLocalBackend(now: Date = new Date()): Backend {
  const seed = buildSeedData(now)
  const saved = readSaved()
  const myFlyerIds = new Set(saved.flyers.map((f) => f.id))
  const flyers: Flyer[] = [...seed.flyers, ...saved.flyers]
  // Saved RSVPs replace seed RSVPs of mine on the same flyer.
  const savedKeys = new Set(saved.rsvps.map((r) => r.flyer_id))
  let rsvps: Rsvp[] = [
    ...seed.rsvps.filter((r) => r.user_id !== DEMO_ME_ID || !savedKeys.has(r.flyer_id)),
    ...saved.rsvps,
  ]
  let me: User = { ...seed.users.find((u) => u.id === DEMO_ME_ID)!, name: saved.name ?? 'You' }
  const listeners = new Set<(e: BackendEvent) => void>()

  const persist = (): void =>
    writeSaved({
      name: me.name === 'You' ? null : me.name,
      flyers: flyers.filter((f) => myFlyerIds.has(f.id)),
      rsvps: rsvps.filter((r) => r.user_id === DEMO_ME_ID),
    })
  const emit = (e: BackendEvent): void => listeners.forEach((l) => l(e))
  const friendIds = (): string[] => [
    ...new Set(seed.friendships.filter((f) => f.user_id === DEMO_ME_ID).map((f) => f.friend_id)),
  ]

  function eligiblePairs(at: Date): { friendId: string; flyer: Flyer }[] {
    const going = new Set(rsvps.filter((r) => r.status === 'going').map((r) => `${r.user_id}|${r.flyer_id}`))
    const near = flyers.filter(
      (f) => isActive(f, at) && distanceMeters(FALLBACK_LOCATION, { lng: f.lng, lat: f.lat }) <= WALK_RADIUS_M,
    )
    return friendIds().flatMap((friendId) =>
      near.filter((flyer) => !going.has(`${friendId}|${flyer.id}`)).map((flyer) => ({ friendId, flyer })),
    )
  }

  function addFriendGoing(): boolean {
    const pairs = eligiblePairs(new Date())
    if (pairs.length === 0) return false
    const { friendId, flyer } = pairs[Math.floor(Math.random() * pairs.length)]
    const next: Rsvp = { user_id: friendId, flyer_id: flyer.id, status: 'going', created_at: new Date().toISOString() }
    rsvps = [...rsvps.filter((r) => !(r.user_id === friendId && r.flyer_id === flyer.id)), next]
    return true
  }

  function upsertMine(flyerId: string, status: RsvpStatus | null): void {
    rsvps = rsvps.filter((r) => !(r.user_id === DEMO_ME_ID && r.flyer_id === flyerId))
    if (status) rsvps.push({ user_id: DEMO_ME_ID, flyer_id: flyerId, status, created_at: new Date().toISOString() })
  }

  return {
    mode: 'local',
    me: async () => me,
    async setDisplayName(name) {
      me = { ...me, name }
      persist()
      return me
    },
    listUsers: async () => seed.users.map((u) => (u.id === DEMO_ME_ID ? me : u)),
    listFriendIds: async () => friendIds(),
    listActiveFlyers: async (at) => flyers.filter((f) => isActive(f, at)),
    async createFlyer(input: NewFlyer, photo?: File) {
      const imageUrl =
        photo && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(photo)
          : input.image_url
      const flyer: Flyer = {
        ...input,
        id: crypto.randomUUID(),
        image_url: imageUrl,
        source: 'user',
        source_url: null,
        created_by: DEMO_ME_ID,
        boosted: false,
      }
      flyers.push(flyer)
      myFlyerIds.add(flyer.id)
      persist()
      emit({ kind: 'flyers' })
      return flyer
    },
    async listRsvps() {
      const at = new Date()
      const activeIds = new Set(flyers.filter((f) => isActive(f, at)).map((f) => f.id))
      return rsvps.filter((r) => r.user_id === DEMO_ME_ID || activeIds.has(r.flyer_id))
    },
    async listMyGoingNights() {
      const byId = new Map(flyers.map((f) => [f.id, f]))
      const nights = rsvps
        .filter((r) => r.user_id === DEMO_ME_ID && r.status === 'going')
        .flatMap((r) => (byId.has(r.flyer_id) ? [nightKey(new Date(byId.get(r.flyer_id)!.starts_at))] : []))
      return nights
    },
    async setRsvp(flyerId, status) {
      upsertMine(flyerId, status)
      persist()
      emit({ kind: 'rsvps' })
    },
    listCrawls: async () => ({ crawls: seed.crawls, stops: seed.crawlStops }),
    async joinCrawl(crawlId) {
      seed.crawlStops.filter((s) => s.crawl_id === crawlId).forEach((s) => upsertMine(s.flyer_id, 'going'))
      persist()
      emit({ kind: 'rsvps' })
    },
    subscribe(onEvent) {
      listeners.add(onEvent)
      let timer: ReturnType<typeof setTimeout> | undefined
      const arm = (): void => {
        timer = setTimeout(() => {
          // Bounded: stop when no friend/flyer pair is left.
          if (!addFriendGoing()) return
          emit({ kind: 'rsvps' })
          arm()
        }, ACTIVITY_INTERVAL_MS)
      }
      arm()
      return () => {
        listeners.delete(onEvent)
        if (timer !== undefined) clearTimeout(timer)
      }
    },
  }
}
