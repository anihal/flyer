// Demo "Neighborhood OS" adapter (S6 W2/X2). These events are simulated: they are not a Bilt API.
// Server-to-server events carry an HMAC-SHA256 hex signature of the raw body in x-bilt-os-signature.
// The Partner Console uses x-partner-key (drops and venue codes only). Venue check-in uses the caller's Supabase token.
import { createHmac, timingSafeEqual } from 'node:crypto'
import { VIBES } from '../../../src/lib/types.ts'
import type { Vibe } from '../../../src/lib/types.ts'
import type { Rpc } from './dropHolds.ts'

const MAX_BODY = 16_384
const VENUE_WINDOW_MS = 5 * 60_000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HASH_RE = /^[0-9a-f]{64}$/
// Loose NYC bounds keep a bad payload off the map.
const NYC = { south: 40.4, north: 41.0, west: -74.3, east: -73.6 }

export interface OsSecrets { os?: string; partner?: string; venue?: string }
export interface OsDeps {
  rpc: Rpc
  secrets: OsSecrets
  userIdFromToken(token: string): Promise<string | null>
  now(): Date
}

export function hmacHex(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body).digest('hex')
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function venueCode(secret: string, flyerId: string, at: Date): string {
  const window = Math.floor(at.getTime() / VENUE_WINDOW_MS)
  return String(parseInt(hmacHex(secret, `${flyerId}:${window}`).slice(0, 8), 16) % 1_000_000).padStart(6, '0')
}

// Accepts the current and the previous five-minute window.
export function checkVenueCode(secret: string, flyerId: string, code: string, at: Date): boolean {
  if (!/^\d{6}$/.test(code)) return false
  return [0, VENUE_WINDOW_MS].some((back) => safeEqual(venueCode(secret, flyerId, new Date(at.getTime() - back)), code))
}

function reply(status: number, body: unknown): Response {
  return Response.json(body, { status })
}

function text(v: unknown, max: number): string | null {
  return typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null
}

export interface DropInput {
  triggerId: string; title: string; description: string | null; vibe: Vibe; lat: number; lng: number
  address: string | null; startsAt: string; endsAt: string; capacity: number; perkLabel: string; merchantName: string
}

export function parseDrop(raw: unknown, now: Date): DropInput | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const title = text(r.title, 80)
  const merchantName = text(r.merchantName, 60)
  const perkLabel = text(r.perkLabel, 80)
  const triggerId = text(r.triggerId, 100)
  const vibe = VIBES.includes(r.vibe as Vibe) ? r.vibe as Vibe : null
  const { lat, lng, capacity } = r
  if (!title || !merchantName || !perkLabel || !triggerId || !vibe) return null
  if (typeof lat !== 'number' || typeof lng !== 'number' || lat < NYC.south || lat > NYC.north || lng < NYC.west || lng > NYC.east) return null
  if (typeof capacity !== 'number' || !Number.isSafeInteger(capacity) || capacity < 1 || capacity > 500) return null
  const start = typeof r.startsAt === 'string' ? Date.parse(r.startsAt) : NaN
  const end = typeof r.endsAt === 'string' ? Date.parse(r.endsAt) : NaN
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end <= now.getTime() || end - start > 12 * 3_600_000) return null
  return {
    triggerId, title, merchantName, perkLabel, vibe, lat, lng, capacity,
    description: text(r.description, 280), address: text(r.address, 120),
    startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString(),
  }
}

async function upsertDrop(rpc: Rpc, d: DropInput): Promise<Response> {
  const { data, error } = await rpc('upsert_merchant_drop', {
    p_trigger_id: d.triggerId, p_title: d.title, p_description: d.description, p_vibe: d.vibe, p_lat: d.lat, p_lng: d.lng,
    p_address: d.address, p_starts_at: d.startsAt, p_ends_at: d.endsAt, p_capacity: d.capacity,
    p_perk_label: d.perkLabel, p_merchant_name: d.merchantName,
  })
  if (error || typeof data !== 'string') return reply(503, { error: 'Drop storage unavailable' })
  return reply(200, { flyerId: data })
}

async function presence(rpc: Rpc, userId: string, flyerId: string, method: string, ref: string): Promise<Response> {
  const { data, error } = await rpc('record_presence', { p_user_id: userId, p_flyer_id: flyerId, p_method: method, p_external_ref: ref })
  if (error || typeof data !== 'string') return reply(503, { error: 'Presence storage unavailable' })
  return reply(200, { outcome: data })
}

async function aliasPresence(deps: OsDeps, body: Record<string, unknown>, method: 'pos_spend' | 'lyft'): Promise<Response> {
  const data = body.data as Record<string, unknown> | undefined
  const alias = typeof data?.aliasHash === 'string' && HASH_RE.test(data.aliasHash) ? data.aliasHash : null
  const flyerId = typeof data?.flyerId === 'string' && UUID_RE.test(data.flyerId) ? data.flyerId : null
  const ref = text(data?.externalRef, 120)
  if (!alias || !flyerId || !ref) return reply(400, { error: 'Expected aliasHash, flyerId and externalRef' })
  const user = await deps.rpc('user_for_alias', { p_alias_hash: alias })
  if (user.error) return reply(503, { error: 'Presence storage unavailable' })
  // An unknown alias is a normal outcome: the member never opted in.
  if (typeof user.data !== 'string') return reply(200, { outcome: 'unlinked' })
  return presence(deps.rpc, user.data, flyerId, method, `${method}:${ref}`)
}

export async function handleOsHook(req: Request, deps: OsDeps): Promise<Response> {
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed' })
  const raw = await req.text()
  if (raw.length > MAX_BODY) return reply(413, { error: 'Body too large' })
  let body: Record<string, unknown>
  try {
    body = JSON.parse(raw)
    if (typeof body !== 'object' || body === null) throw new Error('not an object')
  } catch {
    return reply(400, { error: 'Body must be JSON' })
  }
  const type = body.type
  const signature = req.headers.get('x-bilt-os-signature') ?? ''
  const signed = Boolean(deps.secrets.os && signature && safeEqual(hmacHex(deps.secrets.os, raw), signature))
  const key = req.headers.get('x-partner-key') ?? ''
  const partner = signed || Boolean(deps.secrets.partner && key && safeEqual(deps.secrets.partner, key))

  // Venue check-in comes from a signed-in browser, never from the partner side.
  if (type === 'presence.venue_code') {
    const token = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? ''
    const userId = token ? await deps.userIdFromToken(token) : null
    if (!userId) return reply(401, { error: 'Sign in to check in' })
    const flyerId = typeof body.flyerId === 'string' && UUID_RE.test(body.flyerId) ? body.flyerId : null
    const code = typeof body.code === 'string' ? body.code : ''
    if (!flyerId || !deps.secrets.venue) return reply(400, { error: 'Expected flyerId and code' })
    const now = deps.now()
    if (!checkVenueCode(deps.secrets.venue, flyerId, code, now)) return reply(200, { outcome: 'invalid_code' })
    return presence(deps.rpc, userId, flyerId, 'venue_code', `venue_code:${flyerId}:${Math.floor(now.getTime() / VENUE_WINDOW_MS)}:${userId}`)
  }

  if (!partner) return reply(401, { error: 'Invalid signature' })
  // Presence events need the signed server-to-server channel. The partner key cannot fake visits.
  if (!signed && typeof type === 'string' && type.startsWith('presence.')) return reply(401, { error: 'Invalid signature' })
  switch (type) {
    case 'yield.drop.created':
    case 'yield.drop.updated': {
      const drop = parseDrop(body.data, deps.now())
      return drop ? upsertDrop(deps.rpc, drop) : reply(400, { error: 'Invalid drop' })
    }
    case 'venue.code.issue': {
      const flyerId = typeof body.flyerId === 'string' && UUID_RE.test(body.flyerId) ? body.flyerId : null
      if (!flyerId || !deps.secrets.venue) return reply(400, { error: 'Expected flyerId' })
      return reply(200, { code: venueCode(deps.secrets.venue, flyerId, deps.now()) })
    }
    case 'presence.pos.verified':
      return aliasPresence(deps, body, 'pos_spend')
    case 'presence.lyft.arrived':
      return aliasPresence(deps, body, 'lyft')
    default:
      return reply(400, { error: 'Unknown event type' })
  }
}
