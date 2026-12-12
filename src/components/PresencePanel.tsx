import { useState } from 'react'
import type { FormEvent } from 'react'
import { spotsRemaining } from '../lib/dropInventory.ts'
import type { PresenceOutcome } from '../lib/localYield.ts'
import type { PresenceState } from '../lib/presence.ts'
import type { DropInventory } from '../lib/types.ts'

interface PresencePanelProps {
  inventory?: DropInventory
  state: PresenceState
  canCheckIn: boolean
  onCheckIn?(code: string): Promise<PresenceOutcome | 'unavailable'>
  onSimulateSwipe?(): Promise<PresenceOutcome>
}

const MESSAGES: Record<PresenceOutcome | 'unavailable', string> = {
  verified: 'Check-in saved',
  duplicate: 'Already verified here',
  out_of_window: 'Check-in opens 30 minutes before the start',
  invalid_code: 'That venue code did not match',
  unavailable: 'Check-in is unavailable right now',
}

export function PresencePanel({ inventory, state, canCheckIn, onCheckIn, onSimulateSwipe }: PresencePanelProps) {
  const [code, setCode] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<PresenceOutcome | 'unavailable'>) {
    setBusy(true)
    try {
      setNote(MESSAGES[await action()])
    } catch (e) {
      console.error('Presence check failed', e)
      setNote(MESSAGES.unavailable)
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (onCheckIn && /^\d{6}$/.test(code)) run(() => onCheckIn(code))
  }

  const left = inventory ? spotsRemaining(inventory) : null
  return (
    <section aria-label="Proof of presence" className="mt-3 rounded-xl border-2 border-dashed border-ink/40 p-3 text-sm">
      {inventory && (
        <p className="font-semibold">
          {left === 0 ? 'Sold out' : `${left} of ${inventory.capacity} seats left`} · {inventory.merchant_name}: {inventory.perk_label}
        </p>
      )}
      {state === 'verified' ? (
        <p className="mt-1 font-display text-hot">Here Now ✓ Your visit is verified</p>
      ) : (
        <>
          {state === 'revoked' && <p className="mt-1 text-ink/70">Your earlier check-in was reversed.</p>}
          {canCheckIn && onCheckIn && (
            <form onSubmit={submit} className="mt-2 flex gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                aria-label="Venue code"
                placeholder="6-digit venue code"
                className="min-h-11 min-w-0 flex-1 rounded-lg border-2 border-ink/30 bg-transparent px-3"
              />
              <button type="submit" disabled={busy || code.length !== 6} className="min-h-11 rounded-lg bg-ink px-3 font-display text-paper disabled:opacity-50">
                Check in
              </button>
            </form>
          )}
          {canCheckIn && onSimulateSwipe && (
            <button type="button" disabled={busy} onClick={() => run(onSimulateSwipe)} className="mt-2 min-h-11 w-full rounded-lg border-2 border-ink px-3 font-display disabled:opacity-50">
              Simulate card swipe (local demo)
            </button>
          )}
        </>
      )}
      {note && <p role="status" className="mt-1">{note}</p>}
    </section>
  )
}
