// Local backend: seed data in a closure, with my own changes saved to localStorage.
import { buildDemoData } from '../../data/demoCatalog.ts'
import { nowFor } from '../demoClock.ts'
import { CLUB_KEY } from '../demoClub.ts'
import { answerCrew, CREW_KEY, inviteCrew, loadCrew, saveCrew } from '../demoCrew.ts'
import { BAR_ID, SET_ID, buildDemoNight, DJ_ID, TONY_ID } from '../../data/demoNight.ts'
import { DEMO_ME_ID } from '../../data/seed.ts'
import { WALK_RADIUS_M } from '../filters.ts'
import { distanceMeters, FALLBACK_LOCATION } from '../geo.ts'
import { localInvites } from '../localInvites.ts'
import { dinnerKey, nightPlanKey } from '../nightPlan.ts'
import { savedKey } from '../saved.ts'
import { isActive, nightKey } from '../time.ts'
import type { Flyer, NewFlyer, Rsvp, RsvpStatus, User } from '../types.ts'
import type { Backend, BackendEvent } from './types.ts'

const STORAGE_KEY = 'flyer:local:v1'
const ACTIVITY_INTERVAL_MS = 20_000

export type DemoPersona = 'tony' | 'dj'
const demoKey = (id: string) => `flyer:demo:v1:${id}`
const RESET_KEY = 'flyer:demo:reset'

export function resetDemoNight() {
  try {
    localStorage.removeItem(CREW_KEY)
    localStorage.removeItem(CLUB_KEY)
    for (const id of [TONY_ID, DJ_ID]) {
      localStorage.removeItem(demoKey(id))
      localStorage.removeItem(savedKey('local', id))
      localStorage.removeItem(dinnerKey('local', id))
      localStorage.removeItem(nightPlanKey('local', id))
      localStorage.removeItem(`flyer:invites:v1:${id}`)
      localStorage.removeItem(`flyer.demoPaid:${id}`)
    }
    // Other rehearsal tabs need to discard private in-memory state too.
    localStorage.setItem(RESET_KEY, crypto.randomUUID())
  } catch {
    // Storage may be disabled. A fresh backend still starts in memory.
  }
}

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
function readSaved(key: string): Saved | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(key)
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

function writeSaved(key: string, saved: Saved): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(key, JSON.stringify(saved))
  } catch {
    // Quota or private mode: the session keeps working, only persistence is lost.
  }
}

// A saved list replaces the seed's RSVPs of mine, so removals survive a reload.
// Seed flyers keep their ids but move to each new night, so a save from an earlier
// night keeps only RSVPs on my own flyers. Otherwise a rehearsal RSVP inflates the streak.
function initialRsvps(userId: string, seedRsvps: Rsvp[], saved: Saved | null, tonight: string, seedFlyerIds: Set<string>): Rsvp[] {
  if (!saved) return seedRsvps
  if (saved.night === tonight) return [...seedRsvps.filter((r) => r.user_id !== userId), ...saved.rsvps]
  return [...seedRsvps, ...saved.rsvps.filter((r) => !seedFlyerIds.has(r.flyer_id))]
}

function buildUserFlyer(userId: string, input: NewFlyer, photo?: File): Flyer {
  const canBlob = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
  return {
    ...input,
    id: crypto.randomUUID(),
    image_url: photo && canBlob ? URL.createObjectURL(photo) : input.image_url,
    source: 'user',
    source_url: null,
    created_by: userId,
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

export function createLocalBackend(now: Date = new Date(), persona?: DemoPersona): Backend {
  const rehearsalAt = persona ? now.getTime() : undefined
  const clock = () => nowFor({ rehearsalAt })
  const seed = persona ? buildDemoNight(now) : buildDemoData(now)
  const userId = persona === 'tony' ? TONY_ID : persona === 'dj' ? DJ_ID : DEMO_ME_ID
  const key = persona ? demoKey(userId) : STORAGE_KEY
  const saved = readSaved(key)
  const tonight = nightKey(now)
  const seedFlyerIds = new Set(seed.flyers.map((f) => f.id))
  function mergeSaved(base: Flyer[], changes: Saved | null, owner: string) {
    const own = (changes?.flyers ?? []).filter(f => f.created_by === owner
      && (!seedFlyerIds.has(f.id) || changes?.night === tonight))
    const byId = new Map(base.map(f => [f.id, f]))
    for (const flyer of own) {
      const original = byId.get(flyer.id)
      if (!original || original.created_by === owner) byId.set(flyer.id, flyer)
    }
    return [...byId.values()]
  }
  const flyers = mergeSaved(seed.flyers, saved, userId)
  const myFlyerIds = new Set((saved?.flyers ?? []).filter(f => !seedFlyerIds.has(f.id) || saved?.night === tonight).map(f => f.id))
  let rsvps = initialRsvps(userId, seed.rsvps, saved, tonight, seedFlyerIds)
  const profile = seed.users.find((u) => u.id === userId)!
  let me: User = { ...profile, name: saved?.name ?? (persona ? profile.name : 'You') }

  // Separate saves let both tabs write without overwriting each other's changes.
  const peerId = userId === DJ_ID ? TONY_ID : DJ_ID
  function refreshPeer() {
    const peer = readSaved(demoKey(peerId))
    const peerProfile = seed.users.find(u => u.id === peerId)
    if (peerProfile && peer?.name) peerProfile.name = peer.name
    const peerRows = initialRsvps(peerId, seed.rsvps, peer, tonight, seedFlyerIds)
    rsvps = [...rsvps.filter(r => r.user_id !== peerId), ...peerRows.filter(r => r.user_id === peerId)]
    const keep = flyers.filter(f => f.created_by !== peerId || seedFlyerIds.has(f.id))
    const merged = mergeSaved(keep, peer, peerId)
    flyers.splice(0, flyers.length, ...merged)
  }
  if (persona) refreshPeer()

  const listeners = new Set<(e: BackendEvent) => void>()

  const persist = (): void =>
    writeSaved(key, {
      name: !persona && me.name === 'You' ? null : me.name,
      flyers: flyers.filter((f) => myFlyerIds.has(f.id)),
      rsvps: rsvps.filter((r) => r.user_id === userId),
      night: tonight,
    })
  const emit = (e: BackendEvent): void => listeners.forEach((l) => l(e))
  const friendIds = (): string[] => [
    ...new Set(seed.friendships.filter((f) => f.user_id === userId).map((f) => f.friend_id)),
  ]

  function upsertMine(flyerId: string, status: RsvpStatus | null): void {
    rsvps = rsvps.filter((r) => !(r.user_id === userId && r.flyer_id === flyerId))
    if (status) rsvps.push({ user_id: userId, flyer_id: flyerId, status, created_at: clock().toISOString() })
  }

  function watchDemo() {
    if (typeof window === 'undefined') return () => {}
    const onStorage = (event: StorageEvent) => {
      if (event.key === RESET_KEY) return window.location.reload()
      if (event.key === CLUB_KEY) return emit({ kind: 'flyers' })
      if (event.key === CREW_KEY) return emit({ kind: 'rsvps' })
      if (event.key !== demoKey(peerId)) return
      refreshPeer()
      emit({ kind: 'flyers' })
      emit({ kind: 'rsvps' })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }

  function simulateFriend(): boolean {
    const next = pickFriendRsvp(flyers, rsvps, friendIds(), clock())
    if (!next) return false
    rsvps = [...rsvps.filter((r) => !(r.user_id === next.user_id && r.flyer_id === next.flyer_id)), next]
    emit({ kind: 'rsvps' })
    return true
  }

  const bar = seed.flyers.find(f => f.id === BAR_ID)
  const invites = localInvites(me.id, flyers, clock)
  const eligible = seed.rsvps.filter(r => r.flyer_id === SET_ID && r.status === 'going').map(r => r.user_id)
  const crewRows = () => bar ? loadCrew(bar.starts_at).filter(row => eligible.includes(row.userId)) : []
  const accepted = () => crewRows().filter(row => row.status === 'accepted')

  function changeCrew(update: (rows: ReturnType<typeof crewRows>) => ReturnType<typeof crewRows>) {
    if (!bar || userId !== TONY_ID || !isActive(bar, clock())) throw new Error('Unavailable invitation')
    saveCrew(bar.starts_at, update(crewRows()))
    emit({ kind: 'rsvps' })
  }

  return {
    mode: 'local',
    rehearsal: Boolean(persona),
    rehearsalAt,
    ...invites,
    crew: userId === TONY_ID ? {
      eligible,
      list: crewRows,
      invite(ids) {
        if (!rsvps.some(r => r.flyer_id === BAR_ID && r.user_id === userId && r.status === 'going')) {
          throw new Error('Join the event before inviting friends')
        }
        changeCrew(rows => inviteCrew(rows, eligible.filter(id => friendIds().includes(id)), ids))
      },
      answer(id, accept) {
        changeCrew(rows => answerCrew(rows, id, accept))
      },
    } : undefined,
    async listMyReferrals() {
      const summaries = await invites.listMyReferrals()
      if (!bar || userId !== TONY_ID) return summaries
      const others = summaries.filter(row => row.flyerId !== BAR_ID)
      const guests = accepted().length + (summaries.find(row => row.flyerId === BAR_ID)?.guests ?? 0)
      if (guests) others.push({
        flyerId: bar.id, title: bar.title, startsAt: bar.starts_at, endsAt: bar.ends_at, guests, joinedByInvite: false,
      })
      return others
    },
    me: async () => me,
    async setDisplayName(name) {
      me = { ...me, name }
      persist()
      return me
    },
    listUsers: async () => seed.users.map((u) => (u.id === userId ? me : u)),
    listFriendIds: async () => friendIds(),
    listActiveFlyers: async (at) => flyers.filter((f) => {
      if (!isActive(f, at)) return false
      // Future portfolio dates at the same venue would obscure tonight's set.
      return !persona || f.created_by !== DJ_ID || !seedFlyerIds.has(f.id) || nightKey(new Date(f.starts_at)) <= tonight
    }),
    async listHosted() {
      return flyers.filter(f => f.created_by === userId && f.source === 'user')
    },
    async editFlyer(id, input, photo) {
      const index = flyers.findIndex(f => f.id === id && f.created_by === userId && f.source === 'user')
      const original = flyers[index]
      if (!original) throw new Error('Only the host can edit a flyer')
      const updated = { ...buildUserFlyer(userId, input, photo), id, boosted: original.boosted }
      flyers[index] = updated
      myFlyerIds.add(id)
      persist()
      emit({ kind: 'flyers' })
      return updated
    },
    async createFlyer(input, photo) {
      const flyer = buildUserFlyer(userId, input, photo)
      flyers.push(flyer)
      myFlyerIds.add(flyer.id)
      persist()
      emit({ kind: 'flyers' })
      return flyer
    },
    async listRsvps() {
      const at = clock()
      const activeIds = new Set(flyers.filter((f) => isActive(f, at)).map((f) => f.id))
      const rows = rsvps.filter((r) => r.user_id === userId || activeIds.has(r.flyer_id))
      // Read acceptance and its public RSVP from the same record, including after reload.
      if (bar && activeIds.has(bar.id)) {
        for (const row of accepted()) {
          rows.push({ user_id: row.userId, flyer_id: bar.id, status: 'going', created_at: bar.starts_at })
        }
      }
      return rows
    },
    async listMyGoingVisits() {
      const byId = new Map(flyers.map((f) => [f.id, f]))
      return rsvps
        .filter((r) => r.user_id === userId && r.status === 'going')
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
    subscribe(onEvent) {
      listeners.add(onEvent)
      const stop = persona ? watchDemo() : startActivity(simulateFriend)
      return () => {
        listeners.delete(onEvent)
        stop()
      }
    },
  }
}
