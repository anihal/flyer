import { useState } from 'react'
import type { CrewInvite } from '../lib/demoCrew.ts'
import { hostPoints } from '../lib/referralRewards.ts'
import type { User } from '../lib/types.ts'
import { Avatar } from './Avatar.tsx'

interface CrewPanelProps {
  friends: User[]
  rows: CrewInvite[]
  onInvite(ids: string[]): Promise<void>
  onAnswer(id: string, accept: boolean): Promise<void>
}

export function CrewPanel({ friends, rows, onInvite, onAnswer }: CrewPanelProps) {
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const statuses = new Map(rows.map((row) => [row.userId, row.status]))
  const invited = friends.filter(({ id }) => statuses.get(id) === 'pending' || statuses.get(id) === 'accepted')
  const accepted = invited.filter(({ id }) => statuses.get(id) === 'accepted').length
  const available = friends.filter(({ id }) => !statuses.has(id))
  const ids = available.filter(({ id }) => selected.includes(id)).map(({ id }) => id)

  async function update(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch {
      setError('Couldn’t save your crew. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Invite your crew" className="mt-3 space-y-2 rounded-xl bg-ink p-3 text-sm text-paper">
      <h3 className="font-display text-base text-volt">Invite your crew</h3>
      <p className="text-xs text-paper/80">Flyer demo only · Nobody gets a message.</p>
      <p role="status" className="font-semibold">
        {invited.length} invited · {accepted} accepted · <span className="text-volt">{hostPoints(accepted, false)} demo points</span>
      </p>
      <fieldset disabled={busy} className="min-w-0">
        <legend className="sr-only">Choose friends to invite</legend>
        {!friends.length && <p>No friends are going to the set yet.</p>}
        <ul className="max-h-48 divide-y divide-paper/15 overflow-y-auto">
          {friends.map((friend) => {
            const status = statuses.get(friend.id)
            const canInvite = !status
            const Tag = canInvite ? 'label' : 'div'
            return (
              <li key={friend.id}>
                <Tag className="flex min-h-11 items-center gap-2">
                  <span aria-hidden="true"><Avatar user={friend} size={24} /></span>
                  <span className="min-w-0 flex-1 break-words">{friend.name}</span>
                  {status && <span className={status === 'accepted' ? 'capitalize text-volt' : 'capitalize'}>{status}</span>}
                  {canInvite && (
                    <input
                      type="checkbox"
                      className="size-5 accent-volt"
                      checked={selected.includes(friend.id)}
                      onChange={(event) => setSelected(event.target.checked
                        ? [...selected, friend.id]
                        : selected.filter((id) => id !== friend.id))}
                    />
                  )}
                </Tag>
              </li>
            )
          })}
        </ul>
        {available.length > 0 && (
          <button
            type="button"
            className="mt-2 min-h-11 w-full rounded-lg bg-volt font-display text-ink disabled:opacity-50"
            disabled={!ids.length}
            onClick={() => update(async () => {
              await onInvite(ids)
              setSelected([])
            })}
          >
            {ids.length ? `Invite ${ids.length} ${ids.length === 1 ? 'friend' : 'friends'}` : 'Invite friends'}
          </button>
        )}
      </fieldset>
      {invited.length > 0 && (
        <details className="border-t border-paper/20">
          <summary className="cursor-pointer py-3 font-semibold">Rehearsal · Simulate replies</summary>
          <p className="mb-1 text-xs text-paper/80">Canceling removes their points and closes the invite for this event.</p>
          {invited.map(({ id, name }) => (
            <div key={id} className="flex items-center gap-2 py-1">
              <span className="min-w-0 flex-1 break-words">{name}</span>
              {statuses.get(id) === 'pending' && (
                <button
                  type="button" aria-label={`Accept for ${name}`} disabled={busy}
                  className="min-h-11 rounded-lg border border-volt px-3 text-volt disabled:opacity-50"
                  onClick={() => update(() => onAnswer(id, true))}
                >Accept</button>
              )}
              <button
                type="button" aria-label={`Cancel for ${name}`} disabled={busy}
                className="min-h-11 px-2 underline disabled:opacity-50"
                onClick={() => update(() => onAnswer(id, false))}
              >Cancel</button>
            </div>
          ))}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
