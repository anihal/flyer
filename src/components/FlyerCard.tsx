import { VibeIcon } from './FlyerPin.tsx'
import { VinylClub } from './VinylClub.tsx'
import { hasVinylClub } from '../lib/vinylClub.ts'
import { useDesktop } from '../state/useDesktop.ts'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { BiltPartner } from '../lib/bilt.ts'
import type { Flyer } from '../lib/types.ts'
import type { LngLat } from '../lib/geo.ts'
import { distanceMeters, walkMinutes } from '../lib/geo.ts'
import { formatWindow, isHappeningNow } from '../lib/time.ts'
import { neighborhoodFor } from '../lib/rewards.ts'
import { shareFlyer } from '../lib/share.ts'

const calendar = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
})

const TOAST_MS = 2000

// source_url comes from scraped pages. Block javascript: and other non-web schemes.
function safeHttpUrl(u: string | null): string | null {
  if (!u) return null
  try {
    const p = new URL(u)
    return p.protocol === 'http:' || p.protocol === 'https:' ? p.href : null
  } catch {
    return null
  }
}

interface FlyerCardProps {
  flyer: Flyer
  saved: boolean
  memoryOnly: boolean
  onToggleSaved(): void
  offers: BiltPartner[]
  now: Date
  origin: LngLat
  rsvpSlot?: ReactNode
  inviteSlot?: ReactNode
  nightSlot?: ReactNode
  onClaimDrop?(): Promise<void>
  onClose(): void
}

export function FlyerCard({ flyer, saved, memoryOnly, onToggleSaved, offers, now, origin, rsvpSlot, inviteSlot, nightSlot, onClaimDrop, onClose }: FlyerCardProps) {
  const desktop = useDesktop()
  const [toast, setToast] = useState<string | null>(null)
  const [claiming, setClaiming] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  // A ref keeps the key listener bound once, even when the parent passes a new onClose each render.
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // A pending timer would set state after the card unmounts.
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function showToast(text: string) {
    window.clearTimeout(timer.current)
    setToast(text)
    timer.current = window.setTimeout(() => setToast(null), TOAST_MS)
  }

  async function onShare() {
    try {
      // A user cancel resolves 'shared' inside shareFlyer, so it is swallowed there and shows no toast.
      const result = await shareFlyer(flyer)
      if (result === 'copied') showToast('Link copied')
    } catch {
      // shareFlyer throws only when the browser has neither share nor clipboard.
      showToast("Couldn't share")
    }
  }

  // On success the handler usually leaves the page, so claiming may stay true. The handler shows its own error toast.
  async function onClaim() {
    if (!onClaimDrop) return
    setClaiming(true)
    try {
      await onClaimDrop()
    } catch (err) {
      console.error('Bilt drop claim failed', err)
      setClaiming(false)
    }
  }

  const meters = distanceMeters(origin, { lng: flyer.lng, lat: flyer.lat })
  const km = (meters / 1000).toFixed(1)
  const live = isHappeningNow(flyer, now)
  const sourceHref = safeHttpUrl(flyer.source_url)

  return (
    <>
      <section
        aria-label={flyer.title}
        className="desktop-panel fixed inset-x-0 bottom-0 z-20 max-h-[60vh] animate-[sheet-up_220ms_ease-out] overflow-y-auto rounded-t-2xl bg-paper px-4 pt-4 text-ink shadow-2xl"
        style={{ paddingBottom: 'max(var(--sheet-bottom, 16px), env(safe-area-inset-bottom))' }}
      >
        <button
          type="button"
          aria-label="Close"
          autoFocus={desktop}
          onClick={onClose}
          className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-ink/10 text-xl leading-none"
        >
          ×
        </button>

        <button
          type="button"
          aria-label="Save flyer"
          aria-pressed={saved}
          title={saved ? 'Remove from Saved' : 'Save on this device'}
          onClick={onToggleSaved}
          className="absolute top-2 right-14 flex size-11 items-center justify-center rounded-full bg-ink text-paper aria-pressed:text-volt"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" stroke="currentColor" strokeWidth="2" fill={saved ? 'currentColor' : 'none'}>
            <path d="M5 3h14v18l-7-5-7 5Z" strokeLinejoin="round" />
          </svg>
        </button>

        {flyer.image_url && <img src={flyer.image_url} alt="" className="mb-3 h-40 w-full rounded-lg object-cover" />}

        <h2 className="min-h-10 pr-24 font-display text-2xl leading-tight lg:wrap-anywhere">{flyer.title}</h2>
        {memoryOnly && <p role="status" className="text-sm">Storage unavailable. Save changes last for this visit only.</p>}

        {flyer.description && <p className="mt-2 text-sm leading-snug break-words">{flyer.description}</p>}

        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
          {live && (
            <span className="flex items-center gap-1 text-hot">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-hot" />
              LIVE
            </span>
          )}
          <span>{formatWindow(flyer, now)}</span>
          <span className="basis-full text-xs">{calendar.formatRange(new Date(flyer.starts_at), new Date(flyer.ends_at))} · ET</span>
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 font-hand text-paper">
            <VibeIcon vibe={flyer.vibe} className="size-4" />{flyer.vibe}
          </span>
          {flyer.address && <span className="lg:wrap-anywhere">{flyer.address}</span>}
        </div>
        <p className="mt-1 text-sm text-ink/70">
          {walkMinutes(meters)} min walk · {km} km
        </p>

        {rsvpSlot && <div className="mt-3">{rsvpSlot}</div>}
        {hasVinylClub(flyer, now) && <VinylClub flyerId={flyer.id} />}

        {flyer.boosted && onClaimDrop && (
          <button
            type="button"
            onClick={onClaim}
            disabled={claiming}
            className="mt-4 min-h-11 w-full rounded-lg bg-hot px-4 font-display text-ink disabled:opacity-60"
          >
            {claiming ? 'Opening Bilt Checkout…' : 'Claim with Bilt Checkout'}
          </button>
        )}

        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={onShare}
            className="min-h-11 flex-1 rounded-lg bg-ink px-4 font-display text-paper"
          >
            Share
          </button>
          {sourceHref && (
            <a
              href={sourceHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 flex-1 items-center justify-center rounded-lg border-2 border-ink px-4 font-display"
            >
              Source ↗
            </a>
          )}
        </div>

        {inviteSlot}

        {offers.length > 0 && (
          <div className="mt-4 rounded-xl bg-ink p-3 text-paper break-words">
            <h3 className="font-display text-lg">Bilt dining · {neighborhoodFor(flyer)}</h3>
            <ul className="divide-y divide-paper/10">
              {offers.map(({ name, offer, url }) => (
                <li key={`${name}:${url}`}>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="block min-h-11 py-2">
                    <span className="font-semibold underline">{name} ↗</span>
                    <span className="block text-sm text-volt">{offer}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {nightSlot}
      </section>
      {toast && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-24 z-30 mx-auto w-fit rounded-full bg-ink px-4 py-2 text-sm text-paper shadow-lg"
        >
          {toast}
        </div>
      )}
    </>
  )
}
