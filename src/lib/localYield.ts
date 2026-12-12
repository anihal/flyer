// Local-mode stand-in for migration 0003 (S6 W/X). Same rules as the SQL functions, in memory only.
// Nothing here talks to Bilt, a POS or Lyft: every swipe and claim is an explicit simulation.
import { isActive } from './time.ts'
import type { DropInventory, Flyer, PresenceMethod, PresenceProof, Rsvp } from './types.ts'

const MIN = 60_000
export type ClaimOutcome = 'completed' | 'sold_out' | 'already_claimed' | 'unavailable'
export type PresenceOutcome = 'verified' | 'duplicate' | 'out_of_window' | 'invalid_code'

export interface MerchantDropInput {
  title: string
  merchantName: string
  perkLabel: string
  capacity: number
  minutes: number // drop length from now
  vibe: Flyer['vibe']
  lat: number
  lng: number
}

export function withinPresenceWindow(flyer: Pick<Flyer, 'starts_at' | 'ends_at'>, at: Date): boolean {
  const t = at.getTime()
  return t >= Date.parse(flyer.starts_at) - 30 * MIN && t <= Date.parse(flyer.ends_at) + 60 * MIN
}

// Deterministic demo seats so the map shows urgency without randomness.
export function seedInventory(flyers: readonly Flyer[]): DropInventory[] {
  return flyers.filter((f) => f.boosted).map((f, i) => {
    const capacity = [12, 8, 20, 6][i % 4]
    return {
      flyer_id: f.id, capacity, claimed_count: Math.max(0, capacity - [4, 2, 15, 1][i % 4]), reserved_count: 0,
      unit_price_cents: 100, perk_label: 'Free welcome drink', merchant_name: 'Demo merchant',
    }
  })
}

// Friends already Going to a live event are shown as verified, so Here Now has something to show.
export function seedPresence(flyers: readonly Flyer[], rsvps: readonly Rsvp[], friendIds: readonly string[], now: Date): PresenceProof[] {
  const live = new Set(flyers.filter((f) => Date.parse(f.starts_at) <= now.getTime() && isActive(f, now)).map((f) => f.id))
  const friends = new Set(friendIds)
  return rsvps.filter((r) => r.status === 'going' && friends.has(r.user_id) && live.has(r.flyer_id))
    .filter((_, i) => i % 2 === 0)
    .map((r) => ({ user_id: r.user_id, flyer_id: r.flyer_id, method: 'pos_spend', verified_at: now.toISOString(), revoked_at: null }))
}

export interface LocalYieldState {
  inventory: DropInventory[]
  presence: PresenceProof[]
  claims: Set<string> // `${userId}:${flyerId}`
}

export function claimDrop(state: LocalYieldState, userId: string, flyer: Flyer | undefined, now: Date): ClaimOutcome {
  const inv = flyer && state.inventory.find((i) => i.flyer_id === flyer.id)
  if (!flyer || !inv || !isActive(flyer, now)) return 'unavailable'
  if (state.claims.has(`${userId}:${flyer.id}`)) return 'already_claimed'
  if (inv.claimed_count + inv.reserved_count >= inv.capacity) return 'sold_out'
  state.inventory = state.inventory.map((i) => (i === inv ? { ...i, claimed_count: i.claimed_count + 1 } : i))
  state.claims.add(`${userId}:${flyer.id}`)
  recordPresence(state, userId, flyer, 'checkout', now)
  return 'completed'
}

export function reverseClaim(state: LocalYieldState, userId: string, flyerId: string, now: Date): boolean {
  if (!state.claims.delete(`${userId}:${flyerId}`)) return false
  state.inventory = state.inventory.map((i) => (i.flyer_id === flyerId ? { ...i, claimed_count: Math.max(0, i.claimed_count - 1) } : i))
  state.presence = state.presence.map((p) =>
    p.user_id === userId && p.flyer_id === flyerId && p.method === 'checkout' && !p.revoked_at ? { ...p, revoked_at: now.toISOString() } : p)
  return true
}

export function recordPresence(state: LocalYieldState, userId: string, flyer: Flyer, method: PresenceMethod, now: Date): PresenceOutcome {
  if (!withinPresenceWindow(flyer, now)) return 'out_of_window'
  const current = state.presence.find((p) => p.user_id === userId && p.flyer_id === flyer.id)
  if (current && !current.revoked_at) return 'duplicate'
  const proof: PresenceProof = { user_id: userId, flyer_id: flyer.id, method, verified_at: now.toISOString(), revoked_at: null }
  state.presence = [...state.presence.filter((p) => p !== current), proof]
  return 'verified'
}

export function publishDrop(state: LocalYieldState, input: MerchantDropInput, now: Date): Flyer {
  const flyer: Flyer = {
    id: crypto.randomUUID(), title: input.title, description: `${input.merchantName} Flash Drop · ${input.perkLabel}`,
    vibe: input.vibe, lat: input.lat, lng: input.lng, address: null,
    starts_at: now.toISOString(), ends_at: new Date(now.getTime() + input.minutes * MIN).toISOString(),
    image_url: null, source: 'user', source_url: null, created_by: null, boosted: true,
  }
  state.inventory = [...state.inventory, {
    flyer_id: flyer.id, capacity: input.capacity, claimed_count: 0, reserved_count: 0,
    unit_price_cents: 100, perk_label: input.perkLabel, merchant_name: input.merchantName,
  }]
  return flyer
}
