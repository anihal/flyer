import type { PresenceProof, Rsvp } from './types.ts'

export type PresenceState = 'none' | 'going' | 'verified' | 'revoked'

export function presenceState(rsvp: Pick<Rsvp, 'status'> | undefined, proof: Pick<PresenceProof, 'revoked_at'> | undefined): PresenceState {
  if (proof) return proof.revoked_at ? 'revoked' : 'verified'
  return rsvp?.status === 'going' ? 'going' : 'none'
}

export function verifiedUserIds(proofs: readonly PresenceProof[], flyerId: string): Set<string> {
  return new Set(proofs.filter((p) => p.flyer_id === flyerId && !p.revoked_at).map((p) => p.user_id))
}

export function isVerified(proofs: readonly PresenceProof[], userId: string | null, flyerId: string): boolean {
  return userId !== null && proofs.some((p) => p.user_id === userId && p.flyer_id === flyerId && !p.revoked_at)
}

// The first friend whose proof became active since the last snapshot.
export function newlyVerifiedFriend(prev: readonly PresenceProof[], next: readonly PresenceProof[], friendIds: readonly string[]): PresenceProof | null {
  const before = new Set(prev.filter((p) => !p.revoked_at).map((p) => `${p.user_id}:${p.flyer_id}`))
  const friends = new Set(friendIds)
  return next.find((p) => !p.revoked_at && friends.has(p.user_id) && !before.has(`${p.user_id}:${p.flyer_id}`)) ?? null
}
