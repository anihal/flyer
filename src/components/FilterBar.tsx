import { useEffect, useRef, useState } from 'react'
import type { FilterId } from '../lib/filters.ts'

export interface FilterBarProps {
  active: ReadonlySet<FilterId>
  onToggle(id: FilterId): void
  count: number
  source: 'gps' | 'fallback' | 'demo'
  signedInDemo?: boolean
  hasCrawls: boolean
  onOpenCrawls(): void
}

const CHIPS: ReadonlyArray<{ id: FilterId; label: string }> = [
  { id: 'now', label: 'Happening now' },
  { id: 'soon', label: 'Starting soon' },
  { id: 'walk', label: 'Walking distance' },
  { id: 'neighbors', label: 'Neighbors' },
  { id: 'bilt', label: 'Bilt events' },
  { id: 'paid', label: 'My passes' },
]
const COUNT_UP_MS = 600
// Long enough that a quickly answered permission prompt never shows the note.
const FALLBACK_NOTE_DELAY_MS = 9000

const CHIP_BASE = 'min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold shadow lg:min-h-9 lg:px-3 lg:text-xs lg:hover:border-volt'
const CHIP_ON = 'bg-volt text-ink'
const CHIP_OFF = 'border border-paper/30 bg-ink/85 text-paper'

export function FilterBar({ active, onToggle, count, source, signedInDemo, hasCrawls, onOpenCrawls }: FilterBarProps) {
  // Number shown during the first-load count-up; null once it has finished.
  const [shown, setShown] = useState<number | null>(0)
  const [noteDelayPassed, setNoteDelayPassed] = useState(false)
  const targetRef = useRef(count)
  useEffect(() => {
    targetRef.current = count
  })

  const ready = count > 0
  const animating = shown !== null
  useEffect(() => {
    if (!ready || !animating) return
    const t0 = performance.now()
    let raf = 0
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / COUNT_UP_MS)
      if (p >= 1) {
        setShown(null)
        return
      }
      setShown(Math.round(targetRef.current * p))
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [ready, animating])

  useEffect(() => {
    const id = window.setTimeout(() => setNoteDelayPassed(true), FALLBACK_NOTE_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [])

  const n = ready ? (shown ?? count) : count
  const onlyNow = active.size === 1 && active.has('now')
  const countText = onlyNow ? `${n} happening right now` : `${n} ${n === 1 ? 'thing' : 'things'} happening near you`

  return (
    <div
      className="pointer-events-none absolute inset-x-0 flex flex-col gap-2 lg:static lg:shrink-0 lg:border-b lg:border-paper/20 lg:pb-3"
      style={{ top: 'calc(max(16px, env(safe-area-inset-top)) + 48px)' }}
    >
      <div className="pointer-events-auto flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible">
        {CHIPS.map(({ id, label }) => {
          const on = active.has(id)
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(id)}
              className={`${CHIP_BASE} ${on ? CHIP_ON : CHIP_OFF}`}
            >
              {label}
            </button>
          )
        })}
        {hasCrawls && (
          <button type="button" onClick={onOpenCrawls} className={`${CHIP_BASE} ${CHIP_OFF} font-hand text-hot`}>
            Crawls
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4">
        <p role="status" className="rounded-full bg-paper px-3 py-1 font-display text-xs text-ink shadow">
          {countText}
        </p>
        {signedInDemo && <span className="rounded-full bg-ink px-3 py-1 text-xs text-volt">7pm ET</span>}
        {source === 'demo' && !signedInDemo && <a href="/?demo=off" className="pointer-events-auto rounded-full bg-ink px-3 py-1 text-xs text-volt">7pm ET · Exit demo</a>}
        {source === 'fallback' && noteDelayPassed && (
          <p className="rounded-full bg-ink/85 px-3 py-1 text-xs text-paper/80 shadow lg:px-0">Using Midtown — location off</p>
        )}
      </div>
    </div>
  )
}
