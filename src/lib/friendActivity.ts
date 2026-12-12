import { isActive } from './time.ts'
import type { Flyer, Rsvp } from './types.ts'

export interface FriendActivity {
  kind: 'going' | 'posted'
  userId: string
  flyerId: string
}

export function friendActivity(
  flyers: Flyer[], friendIds: string[], meId: string | null, rsvps: Rsvp[], now: Date,
): FriendActivity[] {
  const friends = new Set(friendIds)
  if (meId) friends.delete(meId)
  const starts = new Map<string, number>()
  const rows = new Map<string, FriendActivity>()
  for (const f of flyers) {
    if (!isActive(f, now)) continue
    starts.set(f.id, Date.parse(f.starts_at))
    if (f.created_by && friends.has(f.created_by)) {
      rows.set(`${f.id}:${f.created_by}`, { kind: 'posted', userId: f.created_by, flyerId: f.id })
    }
  }
  for (const { user_id: userId, flyer_id: flyerId, status } of rsvps) {
    if (status !== 'going' || !friends.has(userId) || !starts.has(flyerId)) continue
    const key = `${flyerId}:${userId}`
    if (!rows.has(key)) rows.set(key, { kind: 'going', userId, flyerId })
  }
  return [...rows.values()].sort((a, b) =>
    starts.get(a.flyerId)! - starts.get(b.flyerId)!
    || a.flyerId.localeCompare(b.flyerId)
    || a.userId.localeCompare(b.userId),
  )
}
