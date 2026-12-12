// Local backend: seed data in a closure, with my own changes saved to localStorage.
import { buildDemoData } from '../../data/demoCatalog.ts'
import { DEMO_ME_ID } from '../../data/seed.ts'
import { WALK_RADIUS_M } from '../filters.ts'
import { distanceMeters, FALLBACK_LOCATION } from '../geo.ts'
import { localInvites } from '../localInvites.ts'
import { claimDrop, publishDrop, recordPresence, reverseClaim, seedInventory, seedPresence } from '../localYield.ts'
import type { LocalYieldState } from '../localYield.ts'
import { isActive, nightKey } from '../time.ts'
import type { Flyer, NewFlyer, Rsvp, RsvpStatus, User } from '../types.ts'
import type { Backend, BackendEvent } from './types.ts'

const STORAGE_KEY = 'flyer:local:v1'
const ACTIVITY_INTERVAL_MS = 20_000

interface Saved {
  name: string | null
  flyers: Flyer[]
  rsvps: Rsvp[]
  night: string | null // nightKey when saved. Older saves have none.
}

function isSaved(v: unknown): v is Saved {
  if (typeof v !== 'object' || v === null) return false
  const d = v as Record<string, unknown>
  return (d.name === null || typeof d.name === 'string') && Array.isArray(d.flyers) && Array.isArray(d.rsvps)
}

// Returns null when nothing usable is saved, so the caller serves seed data.
function readSaved(): Saved | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const data: unknown = JSON.parse(raw)
    if (!isSaved(data)) return null
    const flyers = data.flyers.map((f) =>
      // A blob: URL dies with the page, so drop it to avoid a broken image.
      f.image_url?.startsWith('blob:') ? { ...f, image_url: null } : f,
    )
    const night = typeof (data as { night?: unknown }).night === 'string' ? (data as { night: string }).night : null
    return { name: data.name, flyers, rsvps: data.rsvps, night }
  } catch {
    return null // Corrupt saved data: start clean.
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

// A saved list replaces the seed's RSVPs of mine, so removals survive a reload.
// Seed flyers keep their ids but move to each new night, so a save from an earlier
// night keeps only RSVPs on my own flyers. Otherwise a rehearsal RSVP inflates the streak.
function initialRsvps(seedRsvps: Rsvp[], saved: Saved | null, tonight: string, seedFlyerIds: Set<string>): Rsvp[] {
  if (!saved) return seedRsvps
  if (saved.night === tonight) return [...seedRsvps.filter((r) => r.user_id !== DEMO_ME_ID), ...saved.rsvps]
  return [...seedRsvps, ...saved.rsvps.filter((r) => !seedFlyerIds.has(r.flyer_id))]
}

function buildUserFlyer(input: NewFlyer, photo?: File): Flyer {
  const canBlob = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
  return {
    ...input,
    id: crypto.randomUUID(),
    image_url: photo && canBlob ? URL.createObjectURL(photo) : input.image_url,
    source: 'user',
    source_url: null,
    created_by: DEMO_ME_ID,
    boosted: false,
  }
}

function pickFriendRsvp(flyers: Flyer[], rsvps: Rsvp[], friendIds: string[], at: Date): Rsvp | null {
  const going = new Set(rsvps.filter((r) => r.status === 'going').map((r) => `${r.user_id}|${r.flyer_id}`))
  const near = flyers.filter(
    (f) => isActive(f, at) && distanceMeters(FALLBACK_LOCATION, { lng: f.lng, lat: f.lat }) <= WALK_RADIUS_M,
  )
  const pairs = friendIds.flatMap((friendId) =>
    near.filter((f) => !going.has(`${friendId}|${f.id}`)).map((f) => ({ friendId, flyerId: f.id })),
  )
  if (pairs.length === 0) return null
  const { friendId, flyerId } = pairs[Math.floor(Math.random() * pairs.length)]
  return { user_id: friendId, flyer_id: flyerId, status: 'going', created_at: at.toISOString() }
}

// Re-arms after each tick. Bounded: stops when tick returns false (no pair left).
function startActivity(tick: () => boolean): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const arm = (): void => {
    timer = setTimeout(() => {
      if (tick()) arm()
    }, ACTIVITY_INTERVAL_MS)
  }
  arm()
  return () => {
    if (timer !== undefined) clearTimeout(timer)
  }
}

export function createLocalBackend(now: Date = new Date()): Backend {
  const seed = buildDemoData(now)
  const saved = readSaved()
  const flyers: Flyer[] = [...seed.flyers, ...(saved?.flyers ?? [])]
  const myFlyerIds = new Set((saved?.flyers ?? []).map((f) => f.id))
  const tonight = nightKey(now)
  const seedFlyerIds = new Set(seed.flyers.map((f) => f.id))
  let rsvps: Rsvp[] = initialRsvps(seed.rsvps, saved, tonight, seedFlyerIds)
  let me: User = { ...seed.users.find((u) => u.id === DEMO_ME_ID)!, name: saved?.name ?? 'You' }
  const listeners = new Set<(e: BackendEvent) => void>()

  const persist = (): void =>
    writeSaved({
      name: me.name === 'You' ? null : me.name,
      flyers: flyers.filter((f) => myFlyerIds.has(f.id)),
      rsvps: rsvps.filter((r) => r.user_id === DEMO_ME_ID),
      night: tonight,
    })
  const emit = (e: BackendEvent): void => listeners.forEach((l) => l(e))
  const friendIds = (): string[] => [
    ...new Set(seed.friendships.filter((f) => f.user_id === DEMO_ME_ID).map((f) => f.friend_id)),
  ]

  function upsertMine(flyerId: string, status: RsvpStatus | null): void {
    rsvps = rsvps.filter((r) => !(r.user_id === DEMO_ME_ID && r.flyer_id === flyerId))
    if (status) rsvps.push({ user_id: DEMO_ME_ID, flyer_id: flyerId, status, created_at: new Date().toISOString() })
  }

  const yieldState: LocalYieldState = {
    inventory: seedInventory(flyers), presence: seedPresence(flyers, rsvps, friendIds(), now), claims: new Set(),
  }
  const yieldListeners = new Set<() => void>()
  const yieldChanged = (): void => yieldListeners.forEach((l) => l())
  // Venue codes in local mode use a fixed demo secret and the same five-minute windows as the server.
  const localCode = (flyerId: string, at: Date): string => {
    let h = Math.floor(at.getTime() / 300_000)
    for (const c of flyerId) h = (h * 31 + c.charCodeAt(0)) % 1_000_000
    return String(h).padStart(6, '0')
  }

  function simulateFriend(): boolean {
    const next = pickFriendRsvp(flyers, rsvps, friendIds(), new Date())
    if (!next) return false
    rsvps = [...rsvps.filter((r) => !(r.user_id === next.user_id && r.flyer_id === next.flyer_id)), next]
    emit({ kind: 'rsvps' })
    // S6 demo: a friend heading to a live event also checks in, so Here Now nudges appear locally.
    const at = new Date()
    const flyer = flyers.find((f) => f.id === next.flyer_id)
    if (flyer && Date.parse(flyer.starts_at) <= at.getTime() && recordPresence(yieldState, next.user_id, flyer, 'pos_spend', at) === 'verified') yieldChanged()
    return true
  }

  return {
    mode: 'local',
    ...localInvites(me.id, flyers),
    me: async () => me,
    async setDisplayName(name) {
      me = { ...me, name }
      persist()
      return me
    },
    listUsers: async () => seed.users.map((u) => (u.id === DEMO_ME_ID ? me : u)),
    listFriendIds: async () => friendIds(),
    listActiveFlyers: async (at) => flyers.filter((f) => isActive(f, at)),
    async createFlyer(input, photo) {
      const flyer = buildUserFlyer(input, photo)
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
    async listMyGoingVisits() {
      const byId = new Map(flyers.map((f) => [f.id, f]))
      return rsvps
        .filter((r) => r.user_id === DEMO_ME_ID && r.status === 'going')
        .flatMap((r) => {
          const f = byId.get(r.flyer_id)
          if (!f || !Number.isFinite(Date.parse(f.starts_at))) return []
          return [{ starts_at: f.starts_at, lat: f.lat, lng: f.lng }]
        })
    },
    async listMyGoingNights() {
      return (await this.listMyGoingVisits()).map(visit => nightKey(new Date(visit.starts_at)))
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
    listDropInventory: async () => yieldState.inventory,
    listPresence: async () => yieldState.presence,
    subscribeYield(onChange) {
      yieldListeners.add(onChange)
      return () => { yieldListeners.delete(onChange) }
    },
    async publishMerchantDrop(input) {
      const flyer = publishDrop(yieldState, input, new Date())
      flyers.push(flyer)
      emit({ kind: 'flyers' })
      yieldChanged()
      return flyer.id
    },
    venueCode: async (flyerId) => localCode(flyerId, new Date()),
    async checkIn(flyerId, code) {
      const flyer = flyers.find((f) => f.id === flyerId)
      if (!flyer) return 'unavailable'
      const at = new Date()
      if (code !== localCode(flyerId, at) && code !== localCode(flyerId, new Date(at.getTime() - 300_000))) return 'invalid_code'
      const outcome = recordPresence(yieldState, DEMO_ME_ID, flyer, 'venue_code', at)
      yieldChanged()
      return outcome
    },
    async claimDropLocally(flyerId) {
      const outcome = claimDrop(yieldState, DEMO_ME_ID, flyers.find((f) => f.id === flyerId), new Date())
      if (outcome === 'completed') {
        upsertMine(flyerId, 'going')
        persist()
        emit({ kind: 'rsvps' })
      }
      yieldChanged()
      return outcome
    },
    async reverseDropLocally(flyerId) {
      const done = reverseClaim(yieldState, DEMO_ME_ID, flyerId, new Date())
      yieldChanged()
      return done
    },
    async simulateCardSwipe(flyerId) {
      const flyer = flyers.find((f) => f.id === flyerId)
      if (!flyer) return 'out_of_window'
      const outcome = recordPresence(yieldState, DEMO_ME_ID, flyer, 'pos_spend', new Date())
      yieldChanged()
      return outcome
    },
    subscribe(onEvent) {
      listeners.add(onEvent)
      const stop = startActivity(simulateFriend)
      return () => {
        listeners.delete(onEvent)
        stop()
      }
    },
  }
}
