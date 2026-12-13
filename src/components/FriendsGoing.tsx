import { useMemo, useState } from 'react'
import type { Rsvp, User } from '../lib/types.ts'
import { Avatar } from './Avatar.tsx'

const MAX_AVATARS = 5
const MAX_NAMED = 2

export interface FriendsGoingProps {
  flyerId: string
  rsvps: Rsvp[]
  users: User[]
  friendIds: string[]
  meId: string | null
  hideRsvp?: boolean
  showFriendCount?: boolean
  // The contract is `onToggle(): void`. A returned Promise keeps the button disabled until it settles.
  onToggle(): void | Promise<void>
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name
}

function goingLine(names: string[], total: number): string {
  if (total === 0) return 'Be the first to go'
  const rest = total - names.length
  if (rest === 0) return `${names.join(', ')} going`
  if (names.length === 0) return `${total} going`
  return `${names.join(', ')} + ${rest} going`
}

export function FriendsGoing({ flyerId, rsvps, users, friendIds, meId, hideRsvp, showFriendCount, onToggle }: FriendsGoingProps) {
  const [pending, setPending] = useState(false)

  // Order: me ("You"), then friends, then everyone else.
  const going = useMemo(() => {
    const goingIds = new Set(rsvps.filter((r) => r.flyer_id === flyerId && r.status === 'going').map((r) => r.user_id))
    const friends = new Set(friendIds)
    const byId = new Map(users.map((u) => [u.id, u]))
    const meGoing = meId !== null && goingIds.has(meId)
    const others = [...goingIds].filter((id) => id !== meId)
    const friendUsers = others.filter((id) => friends.has(id)).flatMap((id) => byId.get(id) ?? [])
    const restUsers = others.filter((id) => !friends.has(id)).map((id) => byId.get(id) ?? { id, name: '?', avatar_url: null })
    const me = meGoing ? byId.get(meId) : undefined
    const ordered: User[] = [
      ...(meGoing ? [{ id: meId, name: 'You', avatar_url: me?.avatar_url ?? null }] : []),
      ...friendUsers,
      ...restUsers,
    ]
    const names = [...(meGoing ? ['You'] : []), ...friendUsers.map((u) => firstName(u.name))].slice(0, MAX_NAMED)
    return { meGoing, ordered, total: goingIds.size, friends: friendUsers.length, line: goingLine(names, goingIds.size) }
  }, [flyerId, rsvps, users, friendIds, meId])

  const shown = going.ordered.slice(0, MAX_AVATARS)
  const extra = going.total - shown.length

  async function handleClick() {
    setPending(true)
    try {
      await Promise.resolve(onToggle())
    } catch (e) {
      // The caller owns user-facing feedback (toast); log so the failure is not silent.
      console.error('RSVP toggle failed', e)
    } finally {
      setPending(false)
    }
  }

  return (
    <div>
      {!hideRsvp && <button
        type="button"
        onClick={handleClick}
        disabled={pending || meId === null}
        aria-pressed={going.meGoing}
        className={`min-h-11 w-full rounded-lg px-4 font-display disabled:opacity-60 ${
          going.meGoing ? 'bg-volt text-ink' : 'bg-hot text-paper'
        }`}
      >
        {going.meGoing ? 'Going ✓' : "I'm going"}
      </button>}
      <div className="mt-2 flex items-center gap-2">
        {shown.length > 0 && (
          <div className="flex -space-x-2">
            {shown.map((u) => (
              <span key={u.id} className="rounded-full ring-2 ring-paper">
                <Avatar user={u} size={32} />
              </span>
            ))}
            {extra > 0 && (
              <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-ink px-1 font-display text-xs text-paper ring-2 ring-paper">
                +{extra}
              </span>
            )}
          </div>
        )}
        <p className="text-sm font-semibold">{showFriendCount && going.friends > 0 && <span className="block">{going.friends} {going.friends === 1 ? 'friend' : 'friends'} going</span>}
          {going.line}</p>
      </div>
    </div>
  )
}
