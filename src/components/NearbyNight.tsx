import { useState } from 'react'
import { nearbyNight } from '../lib/nearbyNight.ts'
import { formatClock } from '../lib/time.ts'
import type { Flyer, Rsvp } from '../lib/types.ts'

interface Props {
  memoryOnly: boolean
  anchor: Flyer
  flyers: Flyer[]
  now: Date
  dinnerIds: string[]
  rsvps: Rsvp[]
  friendIds: string[]
  onDinner(flyer: Flyer): void
  onSelect(id: string): void
  onPlan(): void
}

export function NearbyNight({ memoryOnly, anchor, flyers, now, dinnerIds, rsvps, friendIds, onDinner, onSelect, onPlan }: Props) {
  const [tab, setTab] = useState<'dinner' | 'after' | null>(null)
  const choices = tab ? nearbyNight(anchor, flyers, now)[tab] : []
  const dinner = tab === 'dinner'
  const friends = new Set(friendIds)
  return (
    <section className="mt-3 rounded-xl bg-ink p-3 text-paper" aria-label="Make a night of it">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display">Make a night of it</h3>
        <button type="button" className="min-h-11 font-semibold text-volt underline" onClick={onPlan}>My night</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {(['dinner', 'after'] as const).map(key => (
          <button key={key} type="button" aria-expanded={key === tab} onClick={() => setTab(key === tab ? null : key)}
            className="min-h-12 rounded-lg bg-paper px-2 py-1 text-sm font-bold text-ink aria-expanded:bg-volt">
            {key === 'dinner' ? 'Find dinner before' : 'Find something after'}
          </button>
        ))}
      </div>
      {memoryOnly && <p role="status">Dinner changes last until this page reloads.</p>}
      {tab && (
        <div className="mt-3 text-sm">
          <p>{dinner ? 'Walk to the show · No table reserved' : 'Walk from the show · After ' + formatClock(new Date(anchor.ends_at))}</p>
          {!choices.length && <p className="py-3">Nothing nearby fits that time.</p>}
          <ul className="divide-y divide-paper/25">
            {choices.slice(0, 5).map(({ flyer, minutes }) => {
              const count = rsvps.filter(r => r.flyer_id === flyer.id && r.status === 'going' && friends.has(r.user_id)).length
              const saved = dinnerIds.includes(flyer.id)
              return (
                <li key={flyer.id} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-display">{flyer.title}</p>
                    <p>{formatClock(new Date(flyer.starts_at))} · {minutes} min walk</p>
                    {count > 0 && <p className="text-volt">{count} {count === 1 ? 'friend' : 'friends'} going</p>}
                  </div>
                  <button type="button" aria-pressed={dinner ? saved : undefined}
                    onClick={() => dinner ? onDinner(flyer) : onSelect(flyer.id)}
                    className="min-h-11 max-w-28 shrink-0 rounded-lg bg-volt px-3 font-bold text-ink aria-pressed:bg-paper">
                    {dinner ? (saved ? 'Remove dinner' : 'Add to my night') : 'View event'}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
