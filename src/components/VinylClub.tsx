import { useCallback, useEffect, useRef, useState } from 'react'
import { getBackend } from '../lib/backend/index.ts'

type Membership = { status: 'available' | 'pending' } | { status: 'active'; drop: string }

async function requestClub(method: 'GET' | 'POST', signal: AbortSignal, flyerId?: string) {
  const token = await getBackend().accessToken?.()
  if (!token) return null
  const response = await fetch('/api/whop-club' + (flyerId ? '?flyer=' + encodeURIComponent(flyerId) : ''), {
    method,
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    headers: { authorization: `Bearer ${token}` },
    cache: 'no-store',
    redirect: 'error',
  })
  // Vite serves the app shell when the function isn't running.
  if (response.headers.get('content-type')?.includes('text/html')) return null
  if (!response.ok) throw new Error('Club unavailable')
  return await response.json() as Record<string, unknown> | null
}

export function VinylClub({ membersOnly = false, flyerId }: { membersOnly?: boolean, flyerId?: string }) {
  const [membership, setMembership] = useState<Membership | null>(null)
  const [busy, setBusy] = useState<'GET' | 'POST' | null>(null)
  const [error, setError] = useState('')
  const current = useRef<AbortController | null>(null)

  const run = useCallback(async (method: 'GET' | 'POST') => {
    current.current?.abort()
    const controller = new AbortController()
    current.current = controller
    try {
      const data = await requestClub(method, controller.signal, flyerId)
      if (controller.signal.aborted) return
      if (data === null) {
        setMembership(null)
        setBusy(null)
        return
      }
      if (method === 'POST' && data?.status !== 'active') {
        const url = data?.url
        if (typeof url !== 'string' || !/^https:\/\/whop\.com\/checkout\/ch_[a-zA-Z0-9]+\/$/.test(url)) {
          throw new Error('Invalid checkout URL')
        }
        window.location.assign(url)
        return
      }
      if (data?.status === 'active' && typeof data.drop === 'string' && data.drop.trim()) {
        setMembership({ status: 'active', drop: data.drop })
      } else if (data?.status === 'available' || data?.status === 'pending') {
        setMembership({ status: data.status })
      } else {
        throw new Error('Missing membership')
      }
    } catch {
      if (controller.signal.aborted) return
      setError(method === 'POST' ? 'Couldn’t open Whop. Please try again.' : 'Couldn’t verify membership. Check again.')
    }
    setBusy(null)
  }, [flyerId])

  const start = useCallback((method: 'GET' | 'POST') => {
    if (method === 'GET') setMembership(null)
    setBusy(method)
    setError('')
    void run(method)
  }, [run])

  useEffect(() => {
    // Wait for the mounted sheet before issuing a request, including during StrictMode replay.
    const timer = window.setTimeout(() => void run('GET'), 0)
    // The browser may restore this page from its back-forward cache after checkout.
    function onShow(event: PageTransitionEvent) {
      if (event.persisted) start('GET')
    }
    window.addEventListener('pageshow', onShow)
    return () => {
      window.clearTimeout(timer)
      current.current?.abort()
      window.removeEventListener('pageshow', onShow)
    }
  }, [run, start])

  if (membersOnly && membership?.status !== 'active') return null
  if (!membership) return error ? (
    <button type="button" className="mt-2 min-h-11 text-sm underline" onClick={() => start('GET')} disabled={!!busy}>
      Vinyl Club NYC · {busy ? 'Checking…' : error}
    </button>
  ) : null
  const pending = membership.status === 'pending'
  return (
    <section aria-label="Vinyl Club NYC" className="mt-3 rounded-xl bg-ink p-3 text-sm text-paper">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="grid size-8 place-items-center rounded-full border border-paper/50 ring-1 ring-inset ring-paper/20">
          <span className="size-3 rounded-full border-4 border-hot" />
        </span>
        <h3 className="font-display text-lg">Vinyl Club NYC</h3>
      </div>
      {membership.status === 'active' ? (
        <div role="status" className="mt-3 border-t border-dashed border-paper/30 pt-2">
          <p className="font-hand text-volt">Member · Private set list</p>
          <p className="mt-1 whitespace-pre-line break-words">{membership.drop}</p>
        </div>
      ) : (
        <>
          <p className="mt-2">Unlock private set lists in this browser only. RSVP is free. Fictional event demo · No admission included.</p>
          <p className="mt-2 font-semibold text-volt">Live payment · $5 USD now and every 30 days until canceled.</p>
          {pending && (
            <div className="mt-2 border-t border-paper/30 pt-2">
              <p role="status">Payment pending. If you paid, check your membership before reopening checkout.</p>
              <button type="button" disabled={!!busy} onClick={() => start('GET')} className="min-h-11 font-semibold underline">
                {busy === 'GET' ? 'Checking…' : 'Check membership'}
              </button>
            </div>
          )}
          <button type="button" disabled={!!busy} onClick={() => start('POST')} className="mt-2 min-h-11 w-full rounded-lg bg-volt px-3 font-display text-ink disabled:opacity-60">
            {busy === 'POST' ? 'Opening Whop…' : pending ? 'Reopen Whop checkout ↗' : 'Join with Whop ↗'}
          </button>
          {error && <p role="alert" className="mt-2">{error}</p>}
        </>
      )}
    </section>
  )
}
