import { VinylClub } from './VinylClub.tsx'
import { useEffect, useRef } from 'react'
import type { FocusEvent, ReactNode } from 'react'
import type { BiltMemberContext } from '../lib/bilt.ts'
import { neighborhoodBadges } from '../lib/rewards.ts'
import type { Flyer, ReferralSummary, User } from '../lib/types.ts'
import { formatWindow } from '../lib/time.ts'
import { SavedFlyers } from './SavedFlyers.tsx'
import { RewardsWallet } from './RewardsWallet.tsx'
import { Avatar } from './Avatar.tsx'

interface ProfileSheetProps {
  hosting: ReactNode
  referrals: ReferralSummary[] | null | undefined
  now: Date
  me: User
  streak: number
  nightsOut: number
  goingFlyers: Pick<Flyer, 'starts_at' | 'lat' | 'lng'>[]
  planCount: number
  onOpenPlan(): void
  upcoming: Flyer[]
  savedFlyers: Flyer[]
  memoryOnly: boolean
  onSelectSaved(id: string): void
  bilt: BiltMemberContext
  onLogout?(): Promise<void>
  onRename(name: string): Promise<void>
  onClose(): void
}

export function ProfileSheet({ hosting, referrals, now, me, streak, nightsOut, goingFlyers, planCount, onOpenPlan, upcoming, savedFlyers, memoryOnly, onSelectSaved, bilt, onLogout, onRename, onClose }: ProfileSheetProps) {
  const badges = neighborhoodBadges(goingFlyers)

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

  async function onNameBlur(e: FocusEvent<HTMLInputElement>) {
    const input = e.currentTarget
    const name = input.value.trim()
    if (!name || name === me.name) {
      input.value = me.name
      return
    }
    try {
      await onRename(name)
    } catch (err) {
      console.error('Rename failed', err)
      input.value = me.name
    }
  }

  return (
    <section
      aria-label="Profile"
      className="desktop-panel fixed inset-x-0 bottom-0 z-20 max-h-[70vh] animate-[sheet-up_220ms_ease-out] overflow-y-auto rounded-t-2xl bg-paper px-4 pt-4 text-ink shadow-2xl"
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

      <div className="flex items-center gap-3 pr-12">
        <Avatar user={me} size={48} />
        {/* Keyed by name, so an outside rename resets this uncontrolled input. */}
        <input
          key={me.name}
          defaultValue={me.name}
          aria-label="Display name"
          maxLength={40}
          onBlur={onNameBlur}
          className="min-h-11 min-w-0 flex-1 rounded-lg border-2 border-ink/20 bg-transparent px-3 font-display text-xl focus:border-ink focus:outline-none"
        />
      </div>

      {hosting}
      <div className="mt-4 text-center">
        <p className="font-display text-7xl leading-none text-hot">{streak}</p>
        <p className="mt-1 font-hand text-lg">night streak</p>
        <p className="mt-2 text-sm text-ink/70">{nightsOut} nights out</p>
      </div>

      {badges.length > 0 && (
        <ul aria-label="Neighborhood stamps" className="mt-4 flex flex-wrap justify-center gap-2">
          {badges.map(({ neighborhood, nights }) => (
            <li
              key={neighborhood}
              className="rounded-md border-2 border-dashed border-ink/60 px-2 py-1 font-hand text-lg odd:-rotate-2 even:rotate-2"
            >
              {neighborhood === 'Lower East Side' ? 'LES' : neighborhood}
              {nights === 1 ? ' · 1 night' : ` regular · ${nights} nights`}
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={onOpenPlan}
        className="mt-4 flex min-h-11 w-full items-center justify-between rounded-lg bg-ink px-3 text-volt"
      >
        <span className="font-display">Tonight's plan</span>
        <span>{planCount} {planCount === 1 ? 'event' : 'events'} →</span>
      </button>
      <VinylClub membersOnly />
      <RewardsWallet rows={referrals} now={now} />

      <SavedFlyers flyers={savedFlyers} memoryOnly={memoryOnly} now={now} onSelect={onSelectSaved} />

      <h3 className="mt-5 font-display text-lg">Going</h3>
      {upcoming.length === 0 ? (
        <p className="mt-1 text-sm text-ink/70">Nothing planned yet</p>
      ) : (
        <ul className="mt-1 divide-y divide-ink/10">
          {upcoming.map((f) => (
            <li key={f.id} className="py-2">
              <p className="font-semibold lg:wrap-anywhere">{f.title}</p>
              <p className="text-sm text-ink/70">{formatWindow(f, now)}</p>
            </li>
          ))}
        </ul>
      )}

      {bilt.connected && (
        <div className="mt-5 rounded-xl bg-ink p-3 text-paper">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-lg">Bilt</h3>
            {bilt.tierName && <p className="text-sm text-volt">{bilt.tierName}</p>}
          </div>
          {bilt.pointsBalance !== null && (
            <p className="font-display text-2xl">{bilt.pointsBalance.toLocaleString('en-US')} pts</p>
          )}
          {bilt.pointsToNextTier !== null && bilt.nextTierName && (
            <p className="text-sm text-paper/70">
              {bilt.pointsToNextTier.toLocaleString('en-US')} pts to {bilt.nextTierName}
            </p>
          )}
          {bilt.partners.length > 0 && (
            <ul aria-label="Bilt dining partners" className="mt-2 divide-y divide-paper/10 break-words">
              {bilt.partners.slice(0, 3).map((p) => (
                <li key={`${p.name}:${p.url}`}>
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="block min-h-11 py-2">
                    <span className="font-semibold underline">{p.name} ↗</span>
                    {p.offer && <span className="block text-sm text-volt">{p.offer}</span>}
                    {p.neighborhood && <span className="block text-xs text-paper/60">{p.neighborhood}</span>}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {onLogout && <button type="button" onClick={onLogout} className="mt-4 min-h-11 w-full rounded-full border border-ink/30 font-display">Log out</button>}
    </section>
  )
}
