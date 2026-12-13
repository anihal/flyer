import { useEffect, useRef } from 'react'
import { distanceMeters, type LngLat } from '../lib/geo.ts'
import { recommendFlyers } from '../lib/recommendations.ts'
import { VIBES, type Flyer, type Vibe } from '../lib/types.ts'
import { VibeIcon } from './FlyerPin.tsx'

interface ForYouProps {
  flyers: Flyer[]
  preferredVibes: ReadonlySet<Vibe>
  neighborGoingIds: ReadonlySet<string>
  origin: LngLat
  source: 'gps' | 'fallback' | 'demo'
  onVibesChange(vibes: Set<Vibe>): void
  onClose(): void
  onSelect(id: string): void
}

export function ForYou({ flyers, preferredVibes, neighborGoingIds, origin, source, onVibesChange, onClose, onSelect }: ForYouProps) {
  const picks = recommendFlyers(flyers, preferredVibes, neighborGoingIds, origin)
  const close = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const trigger = document.activeElement
    close.current?.focus({ preventScroll: true })
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [onClose])

  function toggle(vibe: Vibe) {
    const next = new Set(preferredVibes)
    if (next.has(vibe)) next.delete(vibe)
    else next.add(vibe)
    onVibesChange(next)
  }

  return (
    <section
      aria-label="For You"
      className="desktop-panel fixed inset-x-0 bottom-0 z-20 max-h-[65dvh] animate-[sheet-up_220ms_ease-out] overflow-y-auto overscroll-contain rounded-t-2xl bg-paper px-4 pt-2 text-ink shadow-2xl lg:pt-4"
      style={{ paddingBottom: 'max(var(--sheet-bottom, 16px), env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-center justify-between lg:sticky lg:top-0 lg:bg-paper">
        <h2 className="font-display text-xl">For You</h2>
        <button ref={close} type="button" className="min-h-11 px-2 font-bold" onClick={onClose}>Close</button>
      </div>
      <div className="flex items-center justify-between text-sm">
        <p>Pick your vibes for this visit</p>
        <button
          type="button"
          disabled={!preferredVibes.size}
          className="min-h-10 px-2 font-bold underline disabled:opacity-50"
          onClick={() => onVibesChange(new Set())}
        >
          Reset vibes
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {VIBES.map((vibe) => (
          <button
            key={vibe}
            type="button"
            aria-pressed={preferredVibes.has(vibe)}
            onClick={() => toggle(vibe)}
            className="flex min-h-9 items-center gap-1 rounded-full border border-ink px-2 text-xs font-bold capitalize aria-pressed:bg-ink aria-pressed:text-volt"
          >
            <VibeIcon vibe={vibe} />{vibe}
          </button>
        ))}
      </div>
      {source === 'fallback' && <p className="mt-3 text-xs">Using Midtown for distance.</p>}
      <ul className="mt-3 divide-y divide-ink/20 border-t border-ink/20" aria-live="polite">
        {picks.map(({ id, reason }) => {
          const flyer = flyers.find((f) => f.id === id)
          if (!flyer) return null
          const miles = (distanceMeters(origin, flyer) / 1609.344).toFixed(1)
          const nearby = `${miles} mi from ${source === 'fallback' ? 'Midtown' : 'you'}`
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
                <VibeIcon vibe={flyer.vibe} className="size-5 shrink-0" />
                <span className="min-w-0 grow">
                  <span className="block wrap-anywhere font-display text-sm">{flyer.title}</span>
                  <span className="text-sm">
                    {reason === 'friends' ? 'Friends going' : reason === 'vibe' ? `You picked ${flyer.vibe}` : nearby}
                  </span>
                </span>
                <span aria-hidden="true">→</span>
              </button>
            </li>
          )
        })}
      </ul>
      {!picks.length && <p className="py-4">No flyers match your current map filters.</p>}
    </section>
  )
}
