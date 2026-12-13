import type { Flyer } from './types.ts'
import { isActive } from './time.ts'

export const VINYL_FLYER = '00000000-0000-4000-8000-020000000001'

// Only explicitly configured events can open the real Whop product.
// Rehearsal offers are separate and never authorize payment.
const sellers = new Map([[VINYL_FLYER, '00000000-0000-4000-8000-010000000002']])

export function liveOfferId(id: string): boolean {
  return sellers.has(id)
}

export function hasVinylClub(flyer: Flyer, now: Date): boolean {
  return flyer.source === 'user' && !flyer.boosted && !!flyer.created_by && sellers.get(flyer.id) === flyer.created_by
    && isActive(flyer, now)
}
