import type { DropInventory, PresenceProof } from './types.ts'

export const BOUNCE_BACK_DAYS = 14
const DAY_MS = 86_400_000

export interface BounceBackPerk {
  flyerId: string
  merchantName: string
  perkLabel: string
  expiresAt: string
}

// A verified visit to a merchant Flash Drop unlocks a 14-day return perk. Revoked visits unlock nothing.
export function activeBounceBacks(proofs: readonly PresenceProof[], inventory: ReadonlyMap<string, DropInventory>, userId: string | null, now: Date): BounceBackPerk[] {
  if (!userId) return []
  return proofs.flatMap((p) => {
    const inv = inventory.get(p.flyer_id)
    if (p.user_id !== userId || p.revoked_at || !inv) return []
    const verified = Date.parse(p.verified_at)
    if (!Number.isFinite(verified)) return []
    const expires = verified + BOUNCE_BACK_DAYS * DAY_MS
    if (expires <= now.getTime()) return []
    return [{ flyerId: p.flyer_id, merchantName: inv.merchant_name, perkLabel: inv.perk_label, expiresAt: new Date(expires).toISOString() }]
  }).sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt))
}
