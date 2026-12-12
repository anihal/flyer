import { useState } from 'react'
import type { Backend } from '../lib/backend/types.ts'
import { referralRewards } from '../lib/referralRewards.ts'
import { copyInvite, shareInvite } from '../lib/share.ts'
import type { Flyer, ReferralSummary } from '../lib/types.ts'

interface InvitePanelProps {
  flyer: Flyer
  summary?: ReferralSummary | null
  mode: Backend['mode']
  going: boolean
  accepted: boolean
  pending: boolean
  error: string | null
  code: string | null
  onInvite(): void
  onAccept?(): void
  onSimulate?(action: 'add' | 'undo'): void
}

const actionClass = 'min-h-11 rounded-lg px-3 font-display disabled:opacity-50'

export function InvitePanel({
  flyer, summary, mode, going, accepted, pending, error, code, onInvite, onAccept, onSimulate,
}: InvitePanelProps) {
  const [sharing, setSharing] = useState(false)
  const [notice, setNotice] = useState('')
  const busy = pending || sharing
  const joined = accepted || !!summary?.joinedByInvite
  const { rate, hostPoints, creditedGuests, nextBonus } = referralRewards(flyer.id, summary?.guests ?? 0, joined)

  async function sendInvite(action: 'share' | 'copy') {
    if (!code || busy) return
    setSharing(true)
    setNotice('')
    try {
      if (action === 'copy') {
        await copyInvite(flyer, code)
        setNotice('Invite link copied')
      } else {
        const result = await shareInvite(flyer, code)
        if (result === 'copied') setNotice('Invite link copied')
      }
    } catch {
      setNotice(action === 'copy' ? 'Couldn’t copy the link. Try sharing it.' : 'Couldn’t share the link. Try copying it.')
    } finally {
      setSharing(false)
    }
  }

  if (summary === null) {
    return <p role="status" className="mt-3 text-sm">{error || 'Invite & Earn is unavailable right now.'}</p>
  }

  return (
    <section aria-label="Invite & Earn" className="mt-4 space-y-2 rounded-xl bg-ink p-3 text-sm text-paper">
      <h3 className="font-display text-base text-volt">{onAccept ? 'You’re invited' : 'Invite & Earn'} · {rate} demo points each</h3>
      <p>
        Every guest who uses this invite for their first Going RSVP earns {rate} points. The inviter earns {rate} per guest for up to five guests.
        Canceling removes both awards. Rejoining earns nothing.
      </p>
      <p className="text-xs text-paper/80">Flyer demo only · No cash value or Bilt rewards.</p>
      {joined && <p role="status" className="font-semibold text-volt">Invite accepted · {rate} demo points</p>}
      {onAccept && !joined && (
        going
          ? <p>You’re already going. This RSVP can’t earn invite points.</p>
          : <button type="button" className={`${actionClass} w-full bg-volt text-ink`} disabled={busy} onClick={onAccept}>Accept invite & go</button>
      )}

      <div aria-live="polite">
        <p className="font-semibold">Your squad · {creditedGuests}/5 guests · {hostPoints} demo points</p>
        <div className="my-1 flex gap-1" aria-hidden="true">
          {[1, 2, 3, 4, 5].map(n => (
            <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= creditedGuests ? 'bg-volt' : 'bg-paper/25'}`} />
          ))}
        </div>
        <p>{nextBonus ? `+${nextBonus.points} bonus at ${nextBonus.at} guests` : 'Both bonuses earned. New guests can still earn points.'}</p>
      </div>
      {code ? (
        <div className="flex gap-2">
          <button type="button" className={`${actionClass} flex-1 bg-volt text-ink`} disabled={busy} onClick={() => sendInvite('share')}>Share invite</button>
          <button type="button" className={`${actionClass} flex-1 border border-paper`} disabled={busy} onClick={() => sendInvite('copy')}>Copy invite</button>
        </div>
      ) : (
        <button type="button" className={`${actionClass} w-full bg-paper text-ink`} disabled={busy} onClick={onInvite}>Invite & Earn</button>
      )}
      {notice && <p role="status">{notice}</p>}

      {mode === 'local' && onSimulate && (
        <div className="border-t border-paper/25 pt-2">
          <p>Local demo · Only simulated guests count on this device.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className={`${actionClass} flex-1 border border-volt text-volt`} disabled={busy || !nextBonus} onClick={() => onSimulate('add')}>Simulate guest RSVP</button>
            <button type="button" className={`${actionClass} underline`} disabled={busy || !creditedGuests} onClick={() => onSimulate('undo')}>Undo</button>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
