import { getBackend } from '../lib/backend/index.ts'
import { useEffect, useState } from 'react'
import type { Flyer, Vibe } from '../lib/types.ts'
import { pinTransform } from '../lib/pinGroups.ts'
import { pinDelayMs } from '../lib/pinStyle.ts'
import { isSponsoredFlyer } from '../lib/referralRewards.ts'
import { isHappeningNow, isStartingSoon, minutesUntilStart } from '../lib/time.ts'

const icons: Record<Vibe, string> = {
  party: 'M3 21 8 7l9 9-14 5ZM6 13l5 5M13 6l1-4M17 8l4-4M18 12l4-1',
  music: 'M9 17V5l12-3v12M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12-3a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  drinks: 'M2 4h20L12 14 2 4Zm4 4h12m-6 6v7m-5 0h10',
  food: 'M4 3v6a3 3 0 0 0 6 0V3M7 3v18M19 21V3q-5 3-5 11h5',
  art: 'M12 3a9 9 0 1 0 0 18c4 0-2-7 5-7 7 0 4-11-5-11ZM7 11h.5M11 7h.5M16 9h.5M8 16h.5',
  popup: 'M3 10 6 3h12l3 7a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM5 13v8h14v-8',
  shopping: 'M5 8h14l2 13H3L5 8Zm4 2V6a3 3 0 0 1 6 0v4',
  comedy: 'M3 4q9 4 18 0v7c0 6-6 10-9 11-3-1-9-5-9-11ZM8 10h1m6 0h1M8 14q4 5 8 0',
  outdoors: 'M12 2 5 11h3l-5 7h18l-5-7h3L12 2Zm0 16v4',
}

export function VibeIcon({ vibe, className = 'size-3.5 shrink-0' }: { vibe: Vibe; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[vibe]} />
    </svg>
  )
}

const MAX_MMSS_MIN = 99

// mm:ss up to 99 minutes, then a short "1h 05m". Clamped at 00:00 once the drop ends.
function formatRemaining(endsAt: string): string {
  const totalSec = Math.max(0, Math.floor((Date.parse(endsAt) - (getBackend().rehearsalAt ?? Date.now())) / 1000))
  if (Number.isNaN(totalSec)) return '00:00'
  const min = Math.floor(totalSec / 60)
  if (min > MAX_MMSS_MIN) return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`
  return `${String(min).padStart(2, '0')}:${String(totalSec % 60).padStart(2, '0')}`
}

// Its own 1-second tick, so only boosted pins re-render every second.
function DropCountdown({ endsAt }: { endsAt: string }) {
  const [label, setLabel] = useState(() => formatRemaining(endsAt))

  useEffect(() => {
    if (getBackend().rehearsal) return
    const id = window.setInterval(() => setLabel(formatRemaining(endsAt)), 1000)
    return () => window.clearInterval(id)
  }, [endsAt])

  return <span className="tabular-nums">{label}</span>
}

export interface FlyerPinProps {
  flyer: Flyer
  now: Date
  index: number
  selected: boolean
  goingCount: number
  nearby?: boolean
  compact?: boolean
  stopNumber?: number
  groupCount?: number
  onSelect(id: string): void
}

export default function FlyerPin({ flyer, now, index, selected, goingCount, nearby, compact, stopNumber, groupCount = 1, onSelect }: FlyerPinProps) {
  const live = isHappeningNow(flyer, now)
  const soon = isStartingSoon(flyer, now)
  const minutes = minutesUntilStart(flyer, now)

  // Bumping the key remounts the badge, which replays the pop animation. Adjusted during render, not in an effect.
  const [prevCount, setPrevCount] = useState(goingCount)
  const [popKey, setPopKey] = useState(0)
  if (goingCount !== prevCount) {
    setPrevCount(goingCount)
    if (goingCount > prevCount) setPopKey((k) => k + 1)
  }

  // Rotation and scale live on the button because MapLibre owns the transform of the outer marker element.
  const { scale, rotation } = pinTransform(flyer, selected)
  const stacked = groupCount > 1
  const sponsored = isSponsoredFlyer(flyer.id)
  const label = stacked ? `Choose from ${groupCount} flyers including ${flyer.title}, ${flyer.vibe}` : `${flyer.title}, ${flyer.vibe}`
  // Quiet pins (no Drop, nobody going, not soon) shrink to a vibe dot so the featured flyers stay readable.
  const quiet = !flyer.boosted && !sponsored && goingCount === 0 && !soon && !selected && stopNumber === undefined

  if (compact && stopNumber !== undefined) {
    return (
      <button
        type="button"
        aria-label={stopNumber === 0 ? `Venue, ${label}` : `Stop ${stopNumber}, ${label}`}
        aria-haspopup={stacked ? 'dialog' : undefined}
        onClick={event => {
          event.stopPropagation()
          onSelect(flyer.id)
        }}
        className={`relative grid ${nearby ? 'size-8 border-2 text-sm' : 'size-11 border-[3px] text-lg'} place-items-center rounded-full border-paper font-display text-ink shadow-lg ${selected || stopNumber === 0 ? 'bg-volt' : 'bg-hot'}`}
      >
        {stopNumber === 0 ? '★' : stopNumber}
        {stacked && <span className="absolute -right-2 -top-2 rounded-full bg-volt px-1 text-xs">+{groupCount - 1}</span>}
      </button>
    )
  }

  if (quiet) {
    return (
      <button
        type="button"
        aria-label={label}
        aria-haspopup={stacked ? 'dialog' : undefined}
        onClick={(e) => {
          e.stopPropagation()
          onSelect(flyer.id)
        }}
        className="flyer-pin-drop relative grid size-8 cursor-pointer place-items-center rounded-full border-2 border-ink bg-paper text-hot shadow-lg"
        style={{ animationDelay: `${pinDelayMs(index)}ms` }}
      >
        <VibeIcon vibe={flyer.vibe} className="size-4" />
        {stacked && (
          <span className="absolute -right-2 -bottom-2 grid h-5 min-w-5 place-items-center rounded-full border-2 border-ink bg-volt px-1 font-display text-[10px] text-ink">
            {groupCount}
          </span>
        )}
      </button>
    )
  }

  return (
    <button
      type="button"
      aria-label={sponsored ? `${label}, demo sponsor, double invite points` : label}
      aria-haspopup={stacked ? 'dialog' : undefined}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(flyer.id)
      }}
      className="flyer-pin-drop relative block w-24 cursor-pointer rounded-sm bg-paper p-2 text-left text-ink shadow-lg transition-transform duration-200"
      style={{
        transform: `rotate(${rotation}deg) scale(${scale})`,
        transformOrigin: '50% 100%',
        animationDelay: `${pinDelayMs(index)}ms`,
      }}
    >
      {stacked && (
        <span className="absolute -right-3 -bottom-3 z-10 grid h-6 min-w-6 place-items-center rounded-full border-2 border-ink bg-volt px-1 font-display text-xs text-ink shadow">
          {groupCount}
        </span>
      )}
      {live && flyer.boosted && (
        <span
          aria-hidden="true"
          className="flyer-pulse-ring pointer-events-none absolute inset-0 rounded-sm border-2 border-hot"
        />
      )}
      {soon && (
        <span className="absolute -right-2 -top-4 whitespace-nowrap rounded-full bg-volt px-2 py-0.5 font-display text-[10px] text-ink shadow">
          in {minutes} min
        </span>
      )}
      {stopNumber !== undefined && (
        <span className="absolute -left-3 -top-3 flex h-6 w-6 items-center justify-center rounded-full bg-hot font-display text-xs text-paper shadow">
          {stopNumber}
        </span>
      )}
      {sponsored && (
        <span aria-hidden="true" className="mb-1 block rounded-sm bg-amber-300 text-center text-[10px] font-bold leading-4">
          2× demo pts
        </span>
      )}
      <span className="line-clamp-2 font-display text-xs leading-tight">{flyer.title}</span>
      <span className="mt-1 flex items-center gap-1 font-hand text-xs leading-none text-hot">
        <VibeIcon vibe={flyer.vibe} />{flyer.vibe}
      </span>
      {flyer.boosted && (
        <span className="mt-1 flex animate-pulse items-center justify-between gap-1 whitespace-nowrap rounded-sm bg-hot px-1 py-0.5 font-display text-[9px] leading-none text-volt">
          <span>Bilt Drop</span>
          <DropCountdown endsAt={flyer.ends_at} />
        </span>
      )}
      {goingCount > 0 && (
        <span
          key={popKey}
          className={`absolute -bottom-3 -left-2 whitespace-nowrap rounded-full ${popKey > 0 ? 'flyer-badge-pop' : ''} bg-ink px-2 py-0.5 font-display text-[10px] text-paper shadow`}
        >
          {goingCount} going
        </span>
      )}
    </button>
  )
}
