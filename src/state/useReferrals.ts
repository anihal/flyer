import { useEffect, useState } from 'react'
import { getBackend } from '../lib/backend/index.ts'
import type { ReferralSummary, Rsvp } from '../lib/types.ts'

// Read only while a card or the profile is visible. A newer RSVP snapshot supersedes in-flight reads.
export function useReferrals(view: string | null, rsvps: Rsvp[]) {
  const [snapshot, setSnapshot] = useState<{
    view: string
    rows: ReferralSummary[] | null
  }>()
  const [revision, setRevision] = useState(0)
  if (!view && snapshot) setSnapshot(undefined)
  useEffect(() => {
    if (!view) return
    let current = true
    const finish = (rows: ReferralSummary[] | null) => {
      if (current) setSnapshot({ view, rows })
    }
    void getBackend().listMyReferrals().then(finish, () => finish(null))
    return () => { current = false }
  }, [view, rsvps, revision])
  // Keep the activity disclosure mounted during background RSVP refreshes.
  const pending = snapshot?.view !== view
  return { rows: snapshot?.rows, pending, reload: () => setRevision(n => n + 1) }
}
