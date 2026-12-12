import { recentRewards, settledSplit } from '../lib/referralRewards.ts'
import type { BounceBackPerk } from '../lib/bounceBack.ts'
import type { ReferralSummary } from '../lib/types.ts'

interface RewardsWalletProps {
  rows: ReferralSummary[] | null | undefined
  now: Date
  verifiedFlyerIds?: ReadonlySet<string>
  perks?: BounceBackPerk[]
}

export function RewardsWallet({ rows, now, verifiedFlyerIds, perks = [] }: RewardsWalletProps) {
  if (!rows) {
    return (
      <p role="status" className="mt-5 text-sm">
        {rows === null ? 'Flyer demo rewards are unavailable right now.' : 'Loading Flyer demo rewards…'}
      </p>
    )
  }

  const { total, events } = recentRewards(rows, now)
  const settled = events.reduce((sum, e) => sum + settledSplit(e, verifiedFlyerIds?.has(e.flyerId) ?? false).settledPoints, 0)
  return (
    <section aria-label="Flyer demo rewards" className="mt-5 rounded-xl border-2 border-dashed border-ink/40 p-3 text-sm">
      <h3 className="font-display text-lg">Flyer demo rewards</h3>
      <p className="font-display text-2xl">{total.toLocaleString('en-US')} demo points</p>
      <p className="flex gap-3 font-semibold">
        <span>Verified (showed up) · {settled.toLocaleString('en-US')}</span>
        <span className="text-ink/70">Pending (RSVP) · {(total - settled).toLocaleString('en-US')}</span>
      </p>
      <p className="text-xs text-ink/75">
        No cash value or redemption. Points expire with event activity, up to seven days after each event ends.
      </p>
      {events.length === 0 ? (
        <p className="mt-2">Use Invite &amp; Earn on a flyer to start a squad.</p>
      ) : (
        <details className="mt-2 border-t border-ink/15">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">Recent activity ({events.length})</summary>
          <ul className="divide-y divide-ink/15">
            {events.map(event => (
              <li key={event.flyerId} className="py-2">
                <div className="flex justify-between gap-2 font-semibold">
                  <span className="min-w-0 break-words">{event.title}</span>
                  <span>+{event.total}</span>
                </div>
                {event.guestPoints > 0 && <p>Joined by invite · +{event.guestPoints}</p>}
                <p>{event.guests} active {event.guests === 1 ? 'guest' : 'guests'} · +{event.creditedGuests * event.rate}</p>
                {event.bonus > 0 && <p>Squad bonuses · +{event.bonus}</p>}
                {Date.parse(event.endsAt) > now.getTime() && (
                  <p className="text-xs text-ink/75">
                    {event.nextBonus
                      ? `Next bonus · +${event.nextBonus.points} at ${event.nextBonus.at} guests`
                      : 'Five-guest cap reached · Both bonuses earned'}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {perks.length > 0 && (
        <div className="mt-2 border-t border-ink/15 pt-2">
          <h4 className="font-semibold">Merchant Bounce-Back</h4>
          <ul>
            {perks.map((p) => (
              <li key={p.flyerId} className="py-1">
                <span className="font-semibold">{p.merchantName}</span> · {p.perkLabel}
                <span className="block text-xs text-ink/75">Come back by {new Date(p.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })} · demo perk</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
