import { DiscoverySheet } from './DiscoverySheet.tsx'
import type { FriendActivity } from '../lib/friendActivity.ts'
import { formatWindow } from '../lib/time.ts'
import type { Flyer, User } from '../lib/types.ts'
import { Avatar } from './Avatar.tsx'

interface FriendsSheetProps {
  rows: FriendActivity[]
  flyers: Flyer[]
  users: User[]
  now: Date
  onClose(): void
  onSelect(id: string): void
}

export function FriendsSheet({ rows, flyers, users, now, onClose, onSelect }: FriendsSheetProps) {
  const byId = new Map(flyers.map(f => [f.id, f]))
  const friends = new Map(users.map(u => [u.id, u]))
  const groups = new Map<string, FriendActivity[]>()
  for (const row of rows) {
    if (!byId.has(row.flyerId)) continue
    const group = groups.get(row.flyerId) ?? []
    group.push(row)
    groups.set(row.flyerId, group)
  }

  return (
    <DiscoverySheet title="Friends" stickyHeader onClose={onClose}>
      {!groups.size ? (
        <p className="py-4">No plans yet. Flyers your friends post or mark Going will appear here.</p>
      ) : (
        <ul className="divide-y divide-ink/20 border-t border-ink/20">
          {[...groups].map(([id, group]) => {
            const flyer = byId.get(id)!
            return (
              <li key={id}>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 py-3 text-left lg:hover:bg-ink/5"
                  onClick={() => {
                    onClose()
                    onSelect(id)
                  }}
                >
                  <span className="min-w-0 grow">
                    <span className="block wrap-anywhere font-display text-sm">{flyer.title}</span>
                    <span className="block text-sm text-ink/70">{formatWindow(flyer, now)}</span>
                    <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5">
                      {group.map(({ userId, kind }) => {
                        const user = friends.get(userId) ?? { name: 'A friend', avatar_url: null }
                        return (
                          <span key={userId} className="flex items-center gap-1.5 text-sm">
                            <span aria-hidden="true"><Avatar user={user} size={24} /></span>
                            <span className="wrap-anywhere">
                              <strong>{user.name}</strong> {kind === 'posted' ? 'posted' : 'is going'}
                            </span>
                          </span>
                        )
                      })}
                    </span>
                  </span>
                  <span aria-hidden="true">→</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </DiscoverySheet>
  )
}
