import { distanceMeters, type LngLat } from '../lib/geo.ts'
import { isSponsoredFlyer } from '../lib/referralRewards.ts'
import { formatWindow, isHappeningNow } from '../lib/time.ts'
import type { Flyer, Vibe } from '../lib/types.ts'
import { VibeIcon } from './FlyerPin.tsx'

const paper: Record<Vibe, string> = {
  party: 'bg-hot',
  music: 'bg-violet-300',
  drinks: 'bg-sky-200',
  food: 'bg-orange-300',
  art: 'bg-pink-200',
  popup: 'bg-volt',
  shopping: 'bg-paper',
  comedy: 'bg-amber-300',
  outdoors: 'bg-emerald-200',
}

interface DesktopFlyersProps {
  flyers: readonly Flyer[]
  now: Date
  origin: LngLat
  onSelect(id: string, button: HTMLButtonElement): void
}

export function DesktopFlyers({ flyers, now, origin, onSelect }: DesktopFlyersProps) {
  return (
    <ul aria-label="Flyers" className="min-h-0 flex-1 divide-y divide-paper/15 overflow-y-auto overscroll-contain text-paper">
      {flyers.map((flyer) => (
        <li key={flyer.id} className="group">
          <button
            type="button"
            onClick={event => onSelect(flyer.id, event.currentTarget)}
            className="flex w-full cursor-pointer items-center gap-4 px-5 py-4 text-left hover:bg-paper/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-volt"
          >
            <span className={`relative flex h-16 w-15 shrink-0 -rotate-3 flex-col items-center justify-center gap-1 rounded-sm font-hand text-xs text-ink shadow-md transition-transform group-even:rotate-3 group-hover:rotate-0 ${paper[flyer.vibe]}`}>
              <span aria-hidden="true" className="absolute -top-1 h-2 w-6 -rotate-6 bg-paper/70" />
              <VibeIcon vibe={flyer.vibe} className="size-6" />
              {flyer.vibe}
            </span>
            <span className="min-w-0 grow">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold">
                <span className={isHappeningNow(flyer, now) ? 'text-volt' : 'text-paper/80'}>
                  {formatWindow(flyer, now)}
                </span>
                {isSponsoredFlyer(flyer.id) && (
                  <span className="rounded-sm bg-amber-300 px-1 text-[11px] font-bold text-ink">Demo sponsor · 2× pts</span>
                )}
              </span>
              <span className="my-1 line-clamp-2 wrap-anywhere font-display leading-tight">{flyer.title}</span>
              <span className="flex gap-1 text-sm text-paper/70">
                <span className="shrink-0">{(distanceMeters(origin, flyer) / 1000).toFixed(1)} km</span>
                {flyer.address && <span className="truncate">· {flyer.address}</span>}
              </span>
            </span>
            <span aria-hidden="true" className="text-lg text-paper/60 group-hover:text-volt">→</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
