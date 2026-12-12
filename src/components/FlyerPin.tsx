import { useState } from 'react'
import type { Flyer } from '../lib/types.ts'
import { pinDelayMs, pinRotationDeg } from '../lib/pinStyle.ts'
import { isHappeningNow, isStartingSoon, minutesUntilStart } from '../lib/time.ts'

export interface FlyerPinProps {
  flyer: Flyer
  now: Date
  index: number
  selected: boolean
  goingCount: number
  stopNumber?: number
  onSelect(id: string): void
}

export default function FlyerPin({ flyer, now, index, selected, goingCount, stopNumber, onSelect }: FlyerPinProps) {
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
  let scale = flyer.boosted ? 1.25 : 1
  if (selected) scale *= 1.1
  const rotation = selected ? 0 : pinRotationDeg(flyer.id)

  return (
    <button
      type="button"
      aria-label={flyer.title}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(flyer.id)
      }}
      className="flyer-pin-drop relative block w-24 cursor-pointer rounded-sm bg-paper p-2 pt-3 text-left text-ink shadow-lg transition-transform duration-200"
      style={{
        transform: `rotate(${rotation}deg) scale(${scale})`,
        transformOrigin: '50% 100%',
        animationDelay: `${pinDelayMs(index)}ms`,
      }}
    >
      {live && (
        <span
          aria-hidden="true"
          className="flyer-pulse-ring pointer-events-none absolute inset-0 rounded-sm border-2 border-hot"
        />
      )}
      <span
        aria-hidden="true"
        className={`absolute -top-2 left-1/2 h-4 w-10 -translate-x-1/2 -rotate-3 opacity-80 ${
          flyer.boosted ? 'bg-hot' : 'bg-volt'
        }`}
      />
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
      <span className="line-clamp-2 block font-display text-xs leading-tight">{flyer.title}</span>
      <span className="mt-1 block font-hand text-xs leading-none text-hot">{flyer.vibe}</span>
      {goingCount > 0 && (
        <span
          key={popKey}
          className={`absolute -bottom-2 -left-2 whitespace-nowrap rounded-full ${popKey > 0 ? 'flyer-badge-pop' : ''} bg-ink px-2 py-0.5 font-display text-[10px] text-paper shadow`}
        >
          {goingCount} going
        </span>
      )}
    </button>
  )
}
