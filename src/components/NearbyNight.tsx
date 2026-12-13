import { formatClock } from '../lib/time.ts'
import type { Flyer, Rsvp } from '../lib/types.ts'

interface Controls {
  tab?: 'before' | 'after'
  onBrowse(tab: 'before' | 'after'): void
  onPlan(): void
}

export function NearbyButtons({ tab, onBrowse, onPlan }: Controls) {
  return (
    <div className={tab ? '' : 'mt-3 rounded-xl bg-ink p-3 text-paper'}>
      {!tab && (
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display">Make a night of it</h3>
          <button type="button" className="min-h-11 font-semibold text-volt underline" onClick={onPlan}>My night</button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {(['before', 'after'] as const).map(key => (
          <button key={key} type="button" aria-pressed={key === tab} onClick={() => onBrowse(key)}
            className="min-h-11 rounded-lg bg-paper px-1 py-1 text-xs sm:text-sm font-bold text-ink aria-pressed:bg-volt">
            Find something {key}
          </button>
        ))}
      </div>
    </div>
  )
}

interface Props extends Controls {
  tab: 'before' | 'after'
  memoryOnly: boolean
  anchor: Flyer
  choices: { flyer: Flyer, minutes: number }[]
  dinnerIds: string[]
  rsvps: Rsvp[]
  friendIds: string[]
  onDinner(flyer: Flyer): void
  onSelect(id: string): void
  onBack(): void
}

export function NearbyNight({ memoryOnly, anchor, tab, choices, dinnerIds, rsvps, friendIds, onDinner, onSelect, onPlan, onBrowse, onBack }: Props) {
  const friends = new Set(friendIds)
  const time = formatClock(new Date(tab === 'before' ? anchor.starts_at : anchor.ends_at))
  return (
    <section className="desktop-panel fixed inset-x-0 bottom-0 z-20 flex h-[45dvh] flex-col rounded-t-2xl bg-ink px-4 text-sm text-paper shadow-2xl"
      aria-label="Near the venue">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="min-h-11 truncate font-display" onClick={onBack}>← {anchor.title}</button>
        <button type="button" className="min-h-11 shrink-0 font-bold text-volt underline" onClick={onPlan}>Tonight's plan</button>
      </div>
      <NearbyButtons tab={tab} onBrowse={onBrowse} onPlan={onPlan} />
      <p role="status" className="py-2 text-xs">{choices.length} nearby · {tab === 'before' ? 'Arrive by' : 'Leave at'} {time} · Within 1.2 km</p>
      {memoryOnly && <p role="status">Dinner changes last until this page reloads.</p>}
      <ul key={tab} className="divide-y divide-paper/20 overflow-y-auto overscroll-contain" style={{ paddingBottom: 'var(--sheet-bottom)' }}>
        {!choices.length && <li className="py-3">Nothing nearby fits that time.</li>}
        {choices.map(({ flyer, minutes }, index) => {
          const count = rsvps.filter(r => r.flyer_id === flyer.id && r.status === 'going' && friends.has(r.user_id)).length
          const saved = dinnerIds.includes(flyer.id)
          const dinner = tab === 'before' && flyer.vibe === 'food'
          return (
            <li key={flyer.id} className="flex items-center gap-2 py-2">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-hot font-display text-ink">{index + 1}</span>
              <button type="button" className="min-h-11 flex-1 text-left" onClick={() => onSelect(flyer.id)}>
                <span className="block font-display">{flyer.title}</span>
                <span className="text-xs">{formatClock(new Date(flyer.starts_at))} · {minutes} min walk</span>
                {count > 0 && <span className="block text-xs text-volt">{count} {count === 1 ? 'friend' : 'friends'} going</span>}
              </button>
              <button type="button" aria-pressed={dinner ? saved : undefined}
                onClick={() => dinner ? onDinner(flyer) : onSelect(flyer.id)}
                className="min-h-11 max-w-28 shrink-0 rounded-lg bg-volt px-3 font-bold text-ink aria-pressed:bg-paper">
                {dinner ? (saved ? 'Remove dinner' : 'Add to my night') : 'View event'}
              </button>
            </li>
          )
        })}
        {tab === 'before' && <li className="py-2 text-xs">Adding dinner saves a stop without reserving a table.</li>}
      </ul>
    </section>
  )
}
