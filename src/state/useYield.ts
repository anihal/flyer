import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getBackend } from '../lib/backend/index.ts'
import type { DropInventory, PresenceProof } from '../lib/types.ts'
import { newlyVerifiedFriend } from '../lib/presence.ts'

// Realtime bursts collapse into one refetch, so pins and open sheets do not churn.
const DEBOUNCE_MS = 1000

export function useYield(friendIds: readonly string[]) {
  const backend = useMemo(() => getBackend(), [])
  const [inventory, setInventory] = useState<DropInventory[]>([])
  const [presence, setPresence] = useState<PresenceProof[]>([])
  const [friendVerified, setFriendVerified] = useState<PresenceProof | null>(null)
  const presenceRef = useRef<PresenceProof[] | null>(null)
  const friendsRef = useRef(friendIds)
  useEffect(() => { friendsRef.current = friendIds })

  useEffect(() => {
    if (!backend.listDropInventory || !backend.listPresence) return
    let alive = true
    let timer: number | undefined
    const load = async () => {
      try {
        const [inv, proofs] = await Promise.all([backend.listDropInventory!(), backend.listPresence!()])
        if (!alive) return
        // The first load sets the baseline, so existing proofs never trigger a nudge.
        if (presenceRef.current) {
          const hit = newlyVerifiedFriend(presenceRef.current, proofs, friendsRef.current)
          if (hit) setFriendVerified(hit)
        }
        presenceRef.current = proofs
        setInventory(inv)
        setPresence(proofs)
      } catch (e) {
        console.error('Yield refetch failed', e)
      }
    }
    load()
    const unsubscribe = backend.subscribeYield?.(() => {
      window.clearTimeout(timer)
      timer = window.setTimeout(load, DEBOUNCE_MS)
    })
    return () => {
      alive = false
      window.clearTimeout(timer)
      unsubscribe?.()
    }
  }, [backend])

  const inventoryById = useMemo(() => new Map(inventory.map((i) => [i.flyer_id, i])), [inventory])
  const clearFriendVerified = useCallback(() => setFriendVerified(null), [])
  return { inventoryById, presence, friendVerified, clearFriendVerified }
}
