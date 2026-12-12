import type { BiltMemberContext, BiltPartner } from './bilt.ts'
import { neighborhoodFor } from './rewards.ts'
import type { Flyer } from './types.ts'

export function offersForFlyer(flyer: Flyer, member: BiltMemberContext): BiltPartner[] {
  if (!member.connected) return []
  const neighborhood = neighborhoodFor(flyer)?.toLowerCase()
  if (!neighborhood) return []
  return member.partners.filter((partner) =>
    partner.neighborhood?.trim().toLowerCase() === neighborhood && partner.offer?.trim(),
  ).slice(0, 3)
}
