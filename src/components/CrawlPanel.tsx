import { useEffect, useState } from 'react'
import type { Crawl, CrawlStop, Flyer } from '../lib/types.ts'
import { formatClock, isActive } from '../lib/time.ts'

interface CrawlPanelProps {
  crawl: Crawl
  crawls: Crawl[]
  onChangeCrawl(id: string): void
  stops: CrawlStop[]
  flyers: Flyer[]
  now: Date
  joined: boolean
  onJoin(): Promise<void>
  onReservePass?(): Promise<void>
  // Labels the checkout button as the simulated demo (?checkout=demo).
  simulatedCheckout?: boolean
  onSelectStop(id: string): void
  onClose(): void
}

export function CrawlPanel({ crawl, crawls, onChangeCrawl, stops, flyers, now, joined, onJoin, onReservePass, simulatedCheckout, onSelectStop, onClose }: CrawlPanelProps) {
  const [pending, setPending] = useState(false)
  const [reserving, setReserving] = useState(false)
  const byId = new Map(flyers.map((f) => [f.id, f]))
  const sorted = [...stops].sort((a, b) => a.position - b.position)

  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [onClose])

  async function join() {
    setPending(true)
    try {
      await onJoin()
    } catch (e) {
      // The caller's onJoin shows the user-facing toast; log here so the error is not lost.
      console.error('joinCrawl failed', e)
    } finally {
      setPending(false)
    }
  }

  async function reserve() {
    if (!onReservePass) return
    setReserving(true)
    try {
      await onReservePass()
    } catch (e) {
      // The caller's onReservePass shows the user-facing toast; log here so the error is not lost.
      console.error('Crawl Pass checkout failed', e)
      setReserving(false)
    }
  }

  return (
    <section
      aria-label={crawl.title}
      className="desktop-panel fixed inset-x-0 bottom-0 z-20 flex h-[45vh] animate-[sheet-up_220ms_ease-out] flex-col rounded-t-2xl bg-paper px-4 pt-4 text-ink shadow-2xl lg:overflow-y-auto"
      style={{ paddingBottom: 'max(var(--sheet-bottom, 16px), env(safe-area-inset-bottom))' }}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-ink/10 text-xl leading-none"
      >
        ×
      </button>

      <select
        aria-label="Choose a crawl"
        className="mr-12 min-h-11 shrink-0 truncate rounded-lg bg-ink px-3 font-display text-base text-volt"
        value={crawl.id}
        disabled={pending || reserving}
        onChange={(event) => onChangeCrawl(event.target.value)}
      >
        {crawls.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>

      <ol className="mt-3 min-h-0 flex-1 overflow-y-auto lg:flex-[1_0_auto] lg:overflow-visible">
        {sorted.map((s, i) => {
          const f = byId.get(s.flyer_id)
          const ended = !f || !isActive(f, now)
          const etaIso = s.eta ?? f?.starts_at
          return (
            <li key={s.flyer_id}>
              <button
                type="button"
                onClick={() => onSelectStop(s.flyer_id)}
                disabled={ended}
                className="flex min-h-11 w-full items-center gap-3 py-2 text-left lg:enabled:hover:bg-ink/5"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hot font-display text-sm text-paper">
                  {i + 1}
                </span>
                <span className={`flex-1 font-display leading-tight lg:wrap-anywhere ${ended ? 'text-ink/50 line-through' : ''}`}>
                  {f?.title ?? 'Ended stop'}
                </span>
                {etaIso && <span className="text-sm text-ink/70">ETA {formatClock(new Date(etaIso))}</span>}
              </button>
            </li>
          )
        })}
      </ol>

      <button
        type="button"
        onClick={join}
        disabled={pending || joined}
        className={`mt-3 min-h-11 w-full shrink-0 rounded-lg px-4 font-display ${
          joined ? 'bg-volt text-ink' : 'bg-hot text-paper'
        } ${pending ? 'opacity-60' : ''}`}
      >
        {joined ? "You're on the crawl ✓" : 'Join crawl'}
      </button>
      {onReservePass && !joined && (
        <button
          type="button"
          onClick={reserve}
          disabled={reserving}
          className={`mt-2 min-h-11 w-full shrink-0 rounded-lg bg-ink px-4 font-display text-volt ${reserving ? 'opacity-60' : ''}`}
        >
          {reserving ? 'Opening Bilt Checkout…' : `Reserve Crawl Pass with Bilt Checkout${simulatedCheckout ? ' · Demo' : ''}`}
        </button>
      )}
    </section>
  )
}
