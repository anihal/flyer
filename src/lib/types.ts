// Shared types. They mirror the Postgres schema in supabase/migrations/.
// Frontend, Netlify Functions, and scripts import this file, so keep it free of browser-only code.

export const VIBES = ['party', 'music', 'drinks', 'food', 'art', 'popup', 'shopping', 'comedy', 'outdoors'] as const
export type Vibe = (typeof VIBES)[number]

export type FlyerSource = 'user' | 'web'
export type RsvpStatus = 'going' | 'interested'

export interface User {
  id: string
  name: string
  avatar_url: string | null
}

export interface WhopOrder {
  id: string
  user_id: string
  created_at: string
  checkout_id: string | null
  membership_id: string | null
  payment_id: string | null
}

export interface Flyer {
  id: string
  title: string
  description: string | null
  vibe: Vibe
  lat: number
  lng: number
  address: string | null
  starts_at: string // ISO 8601
  ends_at: string // ISO 8601
  image_url: string | null
  source: FlyerSource
  source_url: string | null
  created_by: string | null
  boosted: boolean
}

export type NewFlyer = Omit<Flyer, 'id' | 'source' | 'source_url' | 'created_by' | 'boosted'>

export interface Rsvp {
  user_id: string
  flyer_id: string
  status: RsvpStatus
  created_at: string
}

export interface Friendship {
  user_id: string
  friend_id: string
}

export interface Crawl {
  id: string
  title: string
  created_by: string | null
}

// "position" replaces the requested "order" column, because ORDER is a reserved SQL word.
export interface CrawlStop {
  crawl_id: string
  flyer_id: string
  position: number
  eta: string | null // ISO 8601
}

export type InviteOutcome = 'accepted' | 'ineligible' | 'unavailable'

export interface ReferralSummary {
  flyerId: string
  title: string
  startsAt: string
  endsAt: string
  guests: number
  joinedByInvite: boolean
  verifiedGuests?: number // S6: guests with an active presence proof
}

export interface DropInventory {
  flyer_id: string
  capacity: number
  claimed_count: number
  reserved_count: number
  unit_price_cents: number
  perk_label: string
  merchant_name: string
}

export type PresenceMethod = 'checkout' | 'pos_spend' | 'lyft' | 'venue_code'

export interface PresenceProof {
  user_id: string
  flyer_id: string
  method: PresenceMethod
  verified_at: string
  revoked_at: string | null
}
