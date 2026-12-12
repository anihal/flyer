import { useEffect, useState } from 'react'
import { getBackend } from '../lib/backend/index.ts'
import type { ReferralSummary, Rsvp } from '../lib/types.ts'

// Read only while a card or the profile is visible. A newer RSVP snapshot supersedes in-flight reads.
export function useReferrals(view: string | null, rsvps: Rsvp[]) {
  const [rows, setRows] = useState<ReferralSummary[] | null>([])
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!view) return
    let current = true
    void getBackend().listMyReferrals().then(
      result => { if (current) setRows(result) },
      () => { if (current) setRows(null) },
    )
    return () => { current = false }
  }, [view, rsvps, revision])
  return { rows, reload: () => setRevision(n => n + 1) }
}
