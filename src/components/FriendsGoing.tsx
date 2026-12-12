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
  verifiedIds?: ReadonlySet<string>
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

export function FriendsGoing({ flyerId, rsvps, users, friendIds, meId, verifiedIds, onToggle }: FriendsGoingProps) {
  const [pending, setPending] = useState(false)

  // Order: me ("You"), then friends, then everyone else.
  const going = useMemo(() => {
    const goingIds = new Set(rsvps.filter((r) => r.flyer_id === flyerId && r.status === 'going').map((r) => r.user_id))
    const friends = new Set(friendIds)
    const byId = new Map(users.map((u) => [u.id, u]))
    const meGoing = meId !== null && goingIds.has(meId)
    // Verified attendees (S6 Here Now) sort first within friends and everyone else.
    const here = (id: string) => (verifiedIds?.has(id) ? 0 : 1)
    const others = [...goingIds].filter((id) => id !== meId).sort((a, b) => here(a) - here(b))
    const friendUsers = others.filter((id) => friends.has(id)).flatMap((id) => byId.get(id) ?? [])
    const restUsers = others.filter((id) => !friends.has(id)).map((id) => byId.get(id) ?? { id, name: '?', avatar_url: null })
    const me = meGoing ? byId.get(meId) : undefined
    const ordered: User[] = [
      ...(meGoing ? [{ id: meId, name: 'You', avatar_url: me?.avatar_url ?? null }] : []),
      ...friendUsers,
      ...restUsers,
    ]
    const names = [...(meGoing ? ['You'] : []), ...friendUsers.map((u) => firstName(u.name))].slice(0, MAX_NAMED)
    const hereCount = [...goingIds].filter((id) => verifiedIds?.has(id)).length
    return { meGoing, ordered, total: goingIds.size, hereCount, line: goingLine(names, goingIds.size) }
  }, [flyerId, rsvps, users, friendIds, meId, verifiedIds])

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
      <button
        type="button"
        onClick={handleClick}
        disabled={pending || meId === null}
        aria-pressed={going.meGoing}
        className={`min-h-11 w-full rounded-lg px-4 font-display disabled:opacity-60 ${
          going.meGoing ? 'bg-volt text-ink' : 'bg-hot text-paper'
        }`}
      >
        {going.meGoing ? 'Going ✓' : "I'm going"}
      </button>
      <div className="mt-2 flex items-center gap-2">
        {shown.length > 0 && (
          <div className="flex -space-x-2">
            {shown.map((u) => (
              <span key={u.id} className={`relative rounded-full ring-2 ${verifiedIds?.has(u.id) ? 'ring-volt' : 'ring-paper'}`}>
                <Avatar user={u} size={32} />
                {verifiedIds?.has(u.id) && (
                  <span aria-hidden="true" className="absolute -right-1 -bottom-1 rounded-full bg-volt px-0.5 text-[9px] font-bold leading-tight text-ink">✓</span>
                )}
              </span>
            ))}
            {extra > 0 && (
              <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-ink px-1 font-display text-xs text-paper ring-2 ring-paper">
                +{extra}
              </span>
            )}
          </div>
        )}
        <p className="text-sm font-semibold">
          {going.line}
          {going.hereCount > 0 && <span className="ml-1 rounded-full bg-volt px-1.5 text-xs text-ink">Here Now ✓ {going.hereCount}</span>}
        </p>
      </div>
    </div>
  )
}
