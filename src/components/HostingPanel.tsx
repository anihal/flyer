import { formatClock, isActive, nightKey } from '../lib/time.ts'
import type { Flyer, Rsvp, User } from '../lib/types.ts'

interface HostingPanelProps {
  flyers: Flyer[]
  meId: string
  now: Date
  users: User[]
  rsvps: Rsvp[]
  onHost(): void
  onEdit(f: Flyer): void
  onSelect(id: string): void
}

const dateLabel = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', month: 'short', day: 'numeric', weekday: 'short',
})

function Attendees({ guests }: { guests: User[] }) {
  if (!guests.length) return <p className="text-sm text-ink/70">No guests yet</p>
  const preview = guests.slice(0, 4).map((guest) => guest.name).join(', ')
  return (
    <details className="group text-sm">
      <summary className="min-h-11 cursor-pointer py-2">
        <span className="font-semibold">{guests.length} going</span>
        <span className="group-open:hidden"> · {preview}{guests.length > 4 && '…'}</span>
      </summary>
      <ul className="max-h-36 overflow-y-auto border-l-2 border-ink/20 pl-3">
        {guests.map(({ id, name }) => <li key={id} className="py-1">{name}</li>)}
      </ul>
    </details>
  )
}

export function HostingPanel({ flyers, meId, now, users, rsvps, onHost, onEdit, onSelect }: HostingPanelProps) {
  const today = nightKey(now)
  const groups: Record<'Tonight' | 'Upcoming' | 'Past', Flyer[]> = { Tonight: [], Upcoming: [], Past: [] }
  const own = flyers.filter((f) => f.created_by === meId && Number.isFinite(Date.parse(f.starts_at)))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
  for (const flyer of own) {
    if (!isActive(flyer, now)) groups.Past.push(flyer)
    else if (nightKey(new Date(flyer.starts_at)) > today) groups.Upcoming.push(flyer)
    else groups.Tonight.push(flyer)
  }
  groups.Past.reverse()

  function guestsFor(flyer: Flyer) {
    const going = new Set(rsvps.filter((r) => r.flyer_id === flyer.id && r.status === 'going').map((r) => r.user_id))
    return users.filter((user) => user.id !== meId && going.has(user.id))
  }

  function events(list: Flyer[], tonight: boolean) {
    return (
      <ul className="divide-y divide-ink/10">
        {list.map((flyer) => {
          const start = new Date(flyer.starts_at)
          return (
            <li key={flyer.id} className="py-2 wrap-anywhere">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  {tonight ? (
                    <button type="button" onClick={() => onSelect(flyer.id)} className="min-h-11 text-left font-semibold">
                      {flyer.title} →
                    </button>
                  ) : <p className="font-semibold">{flyer.title}</p>}
                  <p className="text-sm text-ink/75">
                    {dateLabel.format(start)} · {formatClock(start)}–{formatClock(new Date(flyer.ends_at))}
                  </p>
                </div>
                {isActive(flyer, now) && (
                  <button
                    type="button" onClick={() => onEdit(flyer)} aria-label={`Edit ${flyer.title}`}
                    className="min-h-11 shrink-0 rounded-lg border border-ink/25 px-3 text-sm font-semibold"
                  >Edit</button>
                )}
              </div>
              {flyer.address && <p className="text-sm text-ink/75">{flyer.address}</p>}
              {tonight && <Attendees guests={guestsFor(flyer)} />}
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <section aria-label="Hosting" className="mt-4 rounded-xl bg-ink/5 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-lg">Hosting</h3>
        <button type="button" className="min-h-11 rounded-lg bg-ink px-3 font-display text-volt" onClick={onHost}>
          Host event
        </button>
      </div>
      <h4 className="mt-2 font-display">Tonight · {groups.Tonight.length}</h4>
      {events(groups.Tonight, true)}
      {(['Upcoming', 'Past'] as const).map((label) => (
        <details key={label} className="border-t border-ink/15">
          <summary className="min-h-11 cursor-pointer py-2.5 font-display">{label} · {groups[label].length}</summary>
          {events(groups[label], false)}
        </details>
      ))}
    </section>
  )
}
