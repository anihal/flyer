import type { BiltPartner } from './bilt.ts'
import type { LngLat } from './geo.ts'
import { distanceMeters } from './geo.ts'
import { formatClock, isActive } from './time.ts'
import type { Flyer } from './types.ts'

// Pairs an event with a nearby dining spot. Never geocodes partners: only the flyer has coordinates.
const MS_PER_MIN = 60_000
export const PRE_LEG_MIN_LEAD = 45
export const PRE_LEG_OFFSET_MIN = 75
export const WALK_RADIUS_M = 1200

export interface StitchedNight {
  flyerId: string
  leg: 'pre' | 'post'
  partner: BiltPartner
  partnerAt: string // ISO 8601
  partnerTimeLabel: string
  flyerTimeLabel: string
  suggestLyft: boolean
  summaryText: string
}

export function stitchNightOut(flyer: Flyer, offers: readonly BiltPartner[], now: Date, origin: LngLat): StitchedNight | null {
  if (!isActive(flyer, now)) return null
  const partner = offers.find((p) => p.name.trim())
  if (!partner) return null
  const startMs = Date.parse(flyer.starts_at)
  const endMs = Date.parse(flyer.ends_at)
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null

  const leg = startMs - now.getTime() >= PRE_LEG_MIN_LEAD * MS_PER_MIN ? 'pre' : 'post'
  const partnerAt = new Date(leg === 'pre' ? startMs - PRE_LEG_OFFSET_MIN * MS_PER_MIN : endMs)
  const partnerTimeLabel = formatClock(partnerAt)
  const flyerTimeLabel = startMs <= now.getTime() ? 'now' : formatClock(new Date(startMs))
  const offer = partner.offer?.trim() ? ` · ${partner.offer.trim()}` : ''
  const summaryText = leg === 'pre'
    ? `${partnerTimeLabel} drinks at ${partner.name}${offer} → ${flyerTimeLabel} ${flyer.title}`
    : `${flyerTimeLabel} ${flyer.title} → ${partnerTimeLabel} late bite at ${partner.name}${offer}`

  return {
    flyerId: flyer.id,
    leg,
    partner: { ...partner },
    partnerAt: partnerAt.toISOString(),
    partnerTimeLabel,
    flyerTimeLabel,
    suggestLyft: distanceMeters(origin, { lng: flyer.lng, lat: flyer.lat }) > WALK_RADIUS_M,
    summaryText,
  }
}
