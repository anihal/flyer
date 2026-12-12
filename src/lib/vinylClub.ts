import type { Flyer } from './types.ts'
import { isActive } from './time.ts'

export const VINYL_FLYER = '00000000-0000-4000-8000-020000000001'

export function hasVinylClub(flyer: Flyer, now: Date): boolean {
  return flyer.id === VINYL_FLYER && flyer.created_by === '00000000-0000-4000-8000-010000000002'
    && flyer.source === 'user' && !flyer.boosted && isActive(flyer, now)
}
