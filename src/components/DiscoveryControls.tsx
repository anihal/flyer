import { useEffect, useRef } from 'react'
import type { DiscoveryQuery } from '../lib/discovery.ts'
import { VIBES, type Vibe } from '../lib/types.ts'
import { VibeIcon } from './FlyerPin.tsx'

interface DiscoveryControlsProps {
  query: DiscoveryQuery
  neighborhoods: readonly string[]
  count: number
  hasSponsors?: boolean
  onChange(query: DiscoveryQuery): void
  onReset(): void
  onClose(): void
}

export function DiscoveryControls({ query, neighborhoods, count, hasSponsors, onChange, onReset, onClose }: DiscoveryControlsProps) {
  const search = useRef<HTMLInputElement>(null)
  useEffect(() => {
    search.current?.focus()
  }, [])

  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [onClose])

  function toggleVibe(vibe: Vibe) {
    const vibes = new Set(query.vibes)
    if (vibes.has(vibe)) vibes.delete(vibe)
    else vibes.add(vibe)
    onChange({ ...query, vibes })
  }

  return (
    <form
      role="search"
      aria-label="Find flyers"
      onSubmit={event => {
        event.preventDefault()
        onClose()
      }}
      className="desktop-panel fixed inset-x-0 bottom-0 z-20 max-h-[65dvh] space-y-2 overflow-y-auto rounded-t-2xl bg-paper px-4 pt-2 text-ink shadow-2xl lg:space-y-4 lg:pt-4"
      style={{ paddingBottom: 'max(var(--sheet-bottom, 16px), env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-center gap-2">
        <h2 className="mr-auto font-display text-xl">Find flyers</h2>
        <button type="button" onClick={onReset} className="min-h-11 px-2 text-sm font-semibold underline">
          Clear all filters
        </button>
        <button type="button" aria-label="Close search" onClick={onClose} className="size-11 rounded-full bg-ink/10 text-xl">
          ×
        </button>
      </div>
      <input
        ref={search}
        type="search"
        aria-label="Search by title, address or vibe"
        placeholder="Title, address or vibe"
        value={query.text}
        onChange={event => onChange({ ...query, text: event.target.value })}
        className="min-h-11 w-full rounded-lg border-2 border-ink/25 px-3 text-base"
      />
      <select
        aria-label="Neighborhood"
        value={query.neighborhood ?? ''}
        onChange={event => onChange({ ...query, neighborhood: event.target.value || null })}
        className="min-h-11 w-full rounded-lg border-2 border-ink/25 bg-paper px-3 text-base"
      >
        <option value="">All neighborhoods</option>
        {query.neighborhood && !neighborhoods.includes(query.neighborhood) && (
          <option>{query.neighborhood}</option>
        )}
        {neighborhoods.map(area => <option key={area}>{area}</option>)}
      </select>
      <div role="group" aria-label="Vibes" className="grid grid-cols-3 gap-1.5">
        {VIBES.map(vibe => (
          <button
            key={vibe}
            type="button"
            aria-pressed={query.vibes.has(vibe)}
            onClick={() => toggleVibe(vibe)}
            className="flex min-h-10 items-center justify-center gap-1 rounded-full bg-ink/10 text-sm font-semibold capitalize aria-pressed:bg-ink aria-pressed:text-volt"
          >
            <VibeIcon vibe={vibe} />{vibe}
          </button>
        ))}
      </div>
      {hasSponsors && (
        <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-300 text-sm font-semibold">
          <input
            type="checkbox"
            checked={query.sponsoredOnly ?? false}
            onChange={event => onChange({ ...query, sponsoredOnly: event.target.checked })}
            className="size-5 accent-ink"
          />
          Demo sponsors only · 2× invite points
        </label>
      )}
      <button type="submit" className="min-h-11 w-full rounded-lg bg-volt font-display">
        Show {count} {count === 1 ? 'flyer' : 'flyers'}
      </button>
    </form>
  )
}
