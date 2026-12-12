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

function str(v: unknown, max = 300): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= max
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
  users: readonly User[], friendIds: readonly string[], meId: string | null, now: Date,
): NightStop[] {
  const byId = new Map(flyers.map((f) => [f.id, f]))
  const stops = new Map<string, NightStop>()
  for (const night of activePlan(plan, now)) {
    const flyer = byId.get(night.flyerId)
    if (!flyer || !isActive(flyer, now) || stops.has(flyer.id)) continue
    stops.set(flyer.id, { flyer, night, friends: [] })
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
  const rest = activePlan(plan, now).filter((n) => n.flyerId !== night.flyerId)
  if (rest.length < activePlan(plan, now).length) return rest
  return [{ ...night, endsAt }, ...rest].slice(0, LIMIT)
}
