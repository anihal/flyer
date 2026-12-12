import { isSponsoredFlyer } from './referralRewards.ts'
import { neighborhoodFor } from './rewards.ts'
import type { Flyer, Vibe } from './types.ts'

export interface DiscoveryQuery {
  text: string
  neighborhood: string | null
  vibes: ReadonlySet<Vibe>
  sponsoredOnly?: boolean
}

export const EMPTY_DISCOVERY: DiscoveryQuery = { text: '', neighborhood: null, vibes: new Set() }

export function neighborhoodsFor(flyers: Flyer[]): string[] {
  return [...new Set(flyers.map(neighborhoodFor).filter(area => area !== null))].sort()
}

export function narrowFlyers(flyers: Flyer[], query: DiscoveryQuery): Flyer[] {
  const text = query.text.trim().toLowerCase()
  return flyers.filter(f => {
    if (query.sponsoredOnly && !isSponsoredFlyer(f.id)) return false
    if (query.neighborhood && neighborhoodFor(f) !== query.neighborhood) return false
    if (query.vibes.size && !query.vibes.has(f.vibe)) return false
    return !text || [f.title, f.address, f.vibe].some(value => value?.toLowerCase().includes(text))
  })
}
