import type { ReferralSummary } from './types.ts'

// Invite & Earn demo points (approved 2026-12-12). They have no cash value and never touch Bilt balances.

// The eight invented sponsor events in src/data/demoCatalog.ts. Never infer sponsorship from titles or boosted.
export const SPONSORED_FLYER_IDS: ReadonlySet<string> = new Set(
  [37, 45, 54, 63, 72, 81, 89, 98].map((n) => `00000000-0000-4000-8000-0200000000${n}`),
)

const BASE_POINTS = 25
const SPONSORED_POINTS = 50
const MAX_CREDITED_GUESTS = 5
// Host bonuses per event, keyed by the accepted-guest threshold.
const BONUSES: ReadonlyArray<readonly [number, number]> = [[3, 50], [5, 100]]

export interface ReferralPoints { host: number; guest: number; total: number }

export function isSponsoredFlyer(flyerId: string): boolean {
  return SPONSORED_FLYER_IDS.has(flyerId)
}

function perPerson(sponsored: boolean): number {
  return sponsored ? SPONSORED_POINTS : BASE_POINTS
}

export const isSponsored = isSponsoredFlyer

function squad(guests: number) {
  const creditedGuests = Number.isSafeInteger(guests) && guests > 0 ? Math.min(guests, MAX_CREDITED_GUESTS) : 0
  const bonus = BONUSES.reduce((sum, [at, pts]) => creditedGuests >= at ? sum + pts : sum, 0)
  const next = BONUSES.find(([at]) => creditedGuests < at)
  const nextBonus = next ? { at: next[0], points: next[1] } : null
  return { creditedGuests, bonus, nextBonus }
}

export function hostPoints(guests: number, sponsored: boolean): number {
  const { creditedGuests, bonus } = squad(guests)
  return creditedGuests * perPerson(sponsored) + bonus
}

export function guestPoints(joinedByInvite: boolean, sponsored: boolean): number {
  return joinedByInvite === true ? perPerson(sponsored) : 0
}

export function eventPoints(summary: { flyerId: string; guests: number; joinedByInvite: boolean }): ReferralPoints {
  const sponsored = isSponsoredFlyer(summary.flyerId)
  const host = hostPoints(summary.guests, sponsored)
  const guest = guestPoints(summary.joinedByInvite, sponsored)
  return { host, guest, total: host + guest }
}

export function referralRewards(flyerId: string, guests: number, joinedByInvite: boolean) {
  const { host, guest, total } = eventPoints({ flyerId, guests, joinedByInvite })
  return { rate: perPerson(isSponsored(flyerId)), ...squad(guests), hostPoints: host, guestPoints: guest, total }
}

export function recentRewards(rows: ReferralSummary[], now: Date) {
  const cutoff = now.getTime() - 7 * 86_400_000
  const events = rows.flatMap(row => {
    if (Date.parse(row.endsAt) <= cutoff) return []
    const score = referralRewards(row.flyerId, row.guests, row.joinedByInvite)
    return score.total ? [{ ...row, ...score }] : []
  }).sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
  return { events, total: events.reduce((sum, event) => sum + event.total, 0) }
}

// S6 X1: points settle only for verified attendance. Pending is the rest of the RSVP-based total.
export function settledSplit(row: { flyerId: string; guests: number; joinedByInvite: boolean; verifiedGuests?: number }, selfVerified: boolean) {
  const total = eventPoints(row).total
  const verifiedGuests = Math.min(row.verifiedGuests ?? 0, row.guests)
  const settled = eventPoints({ flyerId: row.flyerId, guests: verifiedGuests, joinedByInvite: row.joinedByInvite && selfVerified }).total
  return { settledPoints: settled, pendingPoints: total - settled, verifiedGuests }
}
