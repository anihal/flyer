import { useEffect } from 'react'
import { isDemoPartner } from '../data/demoPartners.ts'
import type { NightStop } from '../lib/nightPlan.ts'
import type { StitchedNight } from '../lib/nightStitcher.ts'
import { formatClock, isHappeningNow } from '../lib/time.ts'
import type { Flyer } from '../lib/types.ts'
import { Avatar } from './Avatar.tsx'

interface NightPlanPanelProps {
  stops: NightStop[]
  now: Date
  onSelect(id: string): void
  onClose(): void
}

function DiningPairing({ night }: { night: StitchedNight }) {
  const { partner, leg, partnerAt, partnerTimeLabel } = night
  const time = partnerTimeLabel || (Number.isFinite(Date.parse(partnerAt)) ? formatClock(new Date(partnerAt)) : '')
  return (
    <span className="block rounded-lg bg-ink/5 px-3 py-2 text-sm">
      <span className="block text-xs text-ink/75">
        {leg === 'pre' ? 'Before' : 'After'} the event · {isDemoPartner(partner) ? 'Demo pairing' : 'Bilt dining'}
      </span>
      <span className="font-semibold">{time && `${time} · `}{partner.name}</span>
      {partner.neighborhood && <span> · {partner.neighborhood}</span>}
    </span>
  )
}

function WalkingDirections({ from, to }: { from: Flyer, to?: Flyer }) {
  if (!to || (from.lat === to.lat && from.lng === to.lng)) return null
  const origin = `${from.lat},${from.lng}`
  const destination = `${to.lat},${to.lng}`
  return (
    <a
      href={`https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=walking`}
      target="_blank"
      rel="noopener noreferrer"
      className="ml-11 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
    >
      Walking directions <span className="sr-only">from {from.title} to {to.title} in Google Maps</span> ↗
    </a>
  )
}

export function NightPlanPanel({ stops, now, onSelect, onClose }: NightPlanPanelProps) {
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [onClose])

  return (
    <section
      aria-labelledby="night-plan-title"
      className="desktop-panel fixed inset-x-0 bottom-0 z-20 flex h-[45vh] animate-[sheet-up_220ms_ease-out] flex-col rounded-t-2xl bg-paper px-4 pt-2 text-ink shadow-2xl"
      style={{ paddingBottom: 'max(var(--sheet-bottom, 16px), env(safe-area-inset-bottom))' }}
    >
      <header className="shrink-0 border-b border-ink/15 pb-2">
        <div className="flex items-center justify-between gap-2">
          <h2 id="night-plan-title" className="font-display text-xl">Tonight’s plan</h2>
          <button
            type="button"
            autoFocus
            aria-label="Close"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink/10 text-xl"
          >
            ×
          </button>
        </div>
        {stops.length > 1 && (
          <p className="mt-1 text-xs text-ink/75">The dashed line connects event locations directly.</p>
        )}
      </header>
      {stops.length === 0 ? (
        <p className="overflow-y-auto py-4 text-sm">Tap “I’m going” on a flyer to add your first stop.</p>
      ) : (
        <ol className="min-h-0 flex-1 divide-y divide-ink/15 overflow-y-auto overscroll-contain">
          {stops.map(({ flyer, night, friends }, index) => (
            <li key={flyer.id}>
              <button
                type="button"
                onClick={() => onSelect(flyer.id)}
                className="flex w-full items-start gap-3 rounded-lg py-3 text-left lg:hover:bg-ink/5"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hot font-display text-sm">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 space-y-2 wrap-anywhere">
                  {night?.leg === 'pre' && <DiningPairing night={night} />}
                  <span className="block text-sm">
                    {isHappeningNow(flyer, now) && <span className="mr-2 rounded bg-volt px-1 font-semibold">Now</span>}
                    {formatClock(new Date(flyer.starts_at))}–{formatClock(new Date(flyer.ends_at))}
                    <span className="block font-display text-base leading-tight">{flyer.title}</span>
                    <span className="text-ink/75">{flyer.address?.trim() || `${flyer.lat.toFixed(5)}, ${flyer.lng.toFixed(5)}`}</span>
                  </span>
                  <span className="flex items-center gap-2 text-sm">
                    {friends.length > 0 && (
                      <span aria-hidden="true" className="flex -space-x-1">
                        {friends.slice(0, 3).map((friend) => <Avatar key={friend.id} user={friend} size={24} />)}
                      </span>
                    )}
                    {friends.length ? `Friends going · ${friends.map((friend) => friend.name).join(', ')}` : 'No friends going yet'}
                  </span>
                  {night?.leg === 'post' && <DiningPairing night={night} />}
                </span>
                <span aria-hidden="true" className="self-center text-xl">›</span>
              </button>
              <WalkingDirections from={flyer} to={stops[index + 1]?.flyer} />
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
