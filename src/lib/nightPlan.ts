import type { StitchedNight } from './nightStitcher.ts'
import { isActive } from './time.ts'
import type { Flyer, Rsvp, User } from './types.ts'

// Only manual additions live on this device. Going stops follow the current RSVP rows.
const LIMIT = 20
const MAX_RAW = 32768

export interface PlannedNight extends StitchedNight { endsAt: string }
export type NightStop = { flyer: Flyer, night: StitchedNight | null, friends: User[] }

export function nightPlanKey(mode: 'local' | 'supabase', userId: string) {
  return `flyer:night:v1:${mode}:${userId}`
}

export function dinnerKey(mode: 'local' | 'supabase', userId: string) {
  return `flyer:dinner:v1:${mode}:${userId}`
}

function str(v: unknown, max = 300): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= max
}

type Dinner = Pick<Flyer, 'id' | 'starts_at' | 'ends_at'>

export function parseDinners(raw: string | null): Dinner[] {
  if (!raw || raw.length > MAX_RAW) return []
  try {
    const rows: unknown = JSON.parse(raw)
    if (!Array.isArray(rows)) return []
    const dinners = new Map<string, Dinner>()
    for (const row of rows.slice(0, LIMIT)) {
      if (!str(row?.id, 128) || !str(row.starts_at, 64) || !str(row.ends_at, 64)) continue
      const { id, starts_at, ends_at } = row
      if (Date.parse(starts_at) < Date.parse(ends_at)) dinners.set(id, { id, starts_at, ends_at })
    }
    return [...dinners.values()]
  } catch {
    // A damaged local save should not prevent opening the map.
    return []
  }
}

export function activeDinnerIds(dinners: readonly Dinner[], flyers: readonly Flyer[], now: Date): string[] {
  const ids: string[] = []
  for (const dinner of dinners) {
    if (Date.parse(dinner.ends_at) <= now.getTime()) continue
    const flyer = flyers.find((f) => f.id === dinner.id)
    if (flyer && isActive(flyer, now) && Date.parse(flyer.starts_at) === Date.parse(dinner.starts_at)) ids.push(dinner.id)
  }
  return ids
}

export function toggleSavedDinner(dinners: readonly Dinner[], flyer: Flyer, now: Date): Dinner[] {
  const { id, starts_at, ends_at } = flyer
  const rest = dinners.filter((d) => d.id !== id && Date.parse(d.ends_at) > now.getTime())
  const saved = dinners.some((d) => d.id === id && Date.parse(d.starts_at) === Date.parse(starts_at) && Date.parse(d.ends_at) > now.getTime())
  if (saved || !isActive(flyer, now)) return rest
  return [{ id, starts_at, ends_at }, ...rest].slice(0, LIMIT)
}

export function parseNightPlan(raw: string | null): PlannedNight[] {
  if (!raw || raw.length > MAX_RAW) return []
  try {
    const rows: unknown = JSON.parse(raw)
    if (!Array.isArray(rows)) return []
    return rows.slice(0, LIMIT).flatMap((r) => {
      const p = r?.partner
      if (!str(r?.flyerId, 128) || (r.leg !== 'pre' && r.leg !== 'post') || !str(r.summaryText)) return []
      if (!str(r.partnerAt, 64) || !str(r.endsAt, 64) || !Number.isFinite(Date.parse(r.endsAt))) return []
      if (!str(p?.name, 200) || typeof p.url !== 'string') return []
      return [{
        flyerId: r.flyerId, leg: r.leg, summaryText: r.summaryText, partnerAt: r.partnerAt, endsAt: r.endsAt,
        partnerTimeLabel: str(r.partnerTimeLabel, 20) ? r.partnerTimeLabel : '',
        flyerTimeLabel: str(r.flyerTimeLabel, 20) ? r.flyerTimeLabel : '',
        suggestLyft: r.suggestLyft === true,
        partner: { name: p.name, neighborhood: str(p.neighborhood, 200) ? p.neighborhood : null, offer: str(p.offer, 200) ? p.offer : null, url: p.url },
      }]
    })
  } catch {
    return []
  }
}

export function activePlan(plan: readonly PlannedNight[], now: Date): PlannedNight[] {
  return plan.filter((n) => Date.parse(n.endsAt) > now.getTime())
    .sort((a, b) => Date.parse(a.partnerAt) - Date.parse(b.partnerAt))
}

export function nightStops(
  plan: readonly PlannedNight[], flyers: readonly Flyer[], rsvps: readonly Rsvp[],
  users: readonly User[], friendIds: readonly string[], meId: string | null, now: Date, dinnerIds: readonly string[] = [],
): NightStop[] {
  const byId = new Map(flyers.map((f) => [f.id, f]))
  const stops = new Map<string, NightStop>()
  for (const night of activePlan(plan, now)) {
    const flyer = byId.get(night.flyerId)
    if (!flyer || !isActive(flyer, now) || stops.has(flyer.id)) continue
    stops.set(flyer.id, { flyer, night, friends: [] })
  }

  for (const id of dinnerIds.slice(0, LIMIT)) {
    const flyer = byId.get(id)
    if (flyer && isActive(flyer, now) && !stops.has(id)) stops.set(id, { flyer, night: null, friends: [] })
  }

  // Derive automatic stops so cancellations and failed RSVP writes leave manual plans intact.
  for (const rsvp of rsvps) {
    if (rsvp.user_id !== meId || rsvp.status !== 'going' || stops.has(rsvp.flyer_id)) continue
    const flyer = byId.get(rsvp.flyer_id)
    if (flyer && isActive(flyer, now)) stops.set(flyer.id, { flyer, night: null, friends: [] })
  }

  const ids = new Set(friendIds)
  const friends = new Map(users.filter((u) => u.id !== meId && ids.has(u.id)).map((u) => [u.id, u]))
  for (const rsvp of rsvps) {
    if (rsvp.status !== 'going') continue
    const stop = stops.get(rsvp.flyer_id)
    const friend = friends.get(rsvp.user_id)
    if (stop && friend && !stop.friends.includes(friend)) stop.friends.push(friend)
  }
  // A before-dinner pairing can precede an earlier event’s after-show meal.
  return [...stops.values()].sort((a, b) => Date.parse(a.flyer.starts_at) - Date.parse(b.flyer.starts_at))
}

export function togglePlannedNight(plan: readonly PlannedNight[], night: StitchedNight, endsAt: string, now: Date): PlannedNight[] {
  const active = activePlan(plan, now)
  const rest = active.filter((n) => n.flyerId !== night.flyerId)
  if (rest.length < active.length) return rest
  return [{ ...night, endsAt }, ...rest].slice(0, LIMIT)
}
