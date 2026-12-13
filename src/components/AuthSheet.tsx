import { useEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import type { Backend } from '../lib/backend/types.ts'

export function AuthSheet({ auth, onClose }: { auth: NonNullable<Backend['auth']>; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [mode, setMode] = useState<'login' | 'signup' | 'confirm'>('login')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const signup = mode === 'signup'
  const action = signup ? 'Create account' : 'Sign in'

  useEffect(() => {
    const sheet = dialog.current!
    sheet.showModal()
    return () => sheet.close()
  }, [])

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const password = String(new FormData(event.currentTarget).get('password'))
    setBusy(true)
    setError('')
    try {
      if (signup) {
        if (await auth.signUp(email, password) === 'confirm') setMode('confirm')
      } else {
        await auth.signIn(email, password)
      }
    } catch {
      setError(signup
        ? 'Couldn’t create your account. Check your email and password or try signing in.'
        : 'Couldn’t sign in. Check your email and password and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="auth-title"
      onCancel={event => { event.preventDefault(); onClose() }}
      onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation() }}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-paper p-5 text-ink shadow-2xl backdrop:bg-ink/70 sm:top-0 sm:my-auto sm:rounded-2xl"
      style={{ paddingBottom: 'max(var(--sheet-bottom, 20px), env(safe-area-inset-bottom))' }}
    >
      <button type="button" aria-label="Close" onClick={onClose} className="absolute right-3 top-3 size-11 rounded-full bg-ink/10 text-xl">×</button>
      <h2 id="auth-title" className="pr-10 font-display text-2xl">
        {mode === 'confirm' ? 'Check your email' : action}
      </h2>
      {mode === 'confirm' ? (
        <p role="status" className="mt-3 break-words">Open the confirmation link sent to {email}, then sign in to Flyer.</p>
      ) : (
        <form onSubmit={submit} className="mt-5 grid gap-4">
          <label className="text-sm font-semibold">
            Email
            <input
              type="email" name="email" autoComplete="email" required maxLength={254}
              value={email} onChange={event => setEmail(event.target.value)} disabled={busy}
              className="mt-1 block min-h-12 w-full rounded-lg border-2 border-ink/25 bg-white px-3 text-base font-normal"
            />
          </label>
          <label className="text-sm font-semibold">
            Password
            <input
              key={mode} type="password" name="password" autoComplete={signup ? 'new-password' : 'current-password'}
              required minLength={signup ? 6 : undefined} maxLength={1024} disabled={busy}
              className="mt-1 block min-h-12 w-full rounded-lg border-2 border-ink/25 bg-white px-3 text-base font-normal"
            />
          </label>
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <button type="submit" disabled={busy} className="min-h-12 rounded-lg bg-ink font-display text-volt disabled:opacity-60">
            {busy ? 'Please wait…' : action}
          </button>
        </form>
      )}
      <button
        type="button" disabled={busy}
        onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError('') }}
        className="mt-2 min-h-11 w-full text-sm font-bold underline underline-offset-4"
      >
        {mode === 'login' ? 'Create account' : 'Back to sign in'}
      </button>
      <a href="/?demo=login" className="block min-h-11 py-3 text-center text-sm font-bold underline">Open demo login</a>
    </dialog>
  )
}
