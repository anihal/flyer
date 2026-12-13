import { useState } from 'react'
import type { SubmitEvent } from 'react'

export function DemoLogin() {
  const [invalid, setInvalid] = useState(false)

  function enter(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email')).trim().toLowerCase()
    const persona = email === 'tony@flyer.test' ? 'tony' : email === 'dsol@flyer.test' ? 'dj' : null
    if (!persona || form.get('code') !== 'FlyerNYC') {
      setInvalid(true)
      return
    }
    // This only selects a fictional local profile. Never send these inputs to Supabase.
    const url = new URL(window.location.href)
    url.searchParams.set('demo', persona)
    window.location.replace(url)
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-ink p-5 text-ink">
      <form onSubmit={enter} autoComplete="off" className="grid w-full max-w-sm gap-4 rounded-2xl bg-paper p-6">
        <h1 className="font-display text-3xl">FLYER <span className="text-hot">Demo</span></h1>
        <p className="text-sm">Use a fictional demo ID and code. This rehearsal stays in your browser.</p>
        <label className="font-semibold">Demo email
          <input required type="email" name="email" maxLength={80} autoComplete="off"
            className="mt-1 block min-h-12 w-full rounded-lg border border-ink/30 bg-white px-3 font-normal" />
        </label>
        <label className="font-semibold">Demo code
          <input required name="code" maxLength={32} autoComplete="off"
            className="mt-1 block min-h-12 w-full rounded-lg border border-ink/30 bg-white px-3 font-normal" />
        </label>
        {invalid && <p role="alert" className="text-sm text-red-800">Check the demo email and code.</p>}
        <button className="min-h-12 rounded-lg bg-ink font-display text-volt">Enter demo</button>
      </form>
    </main>
  )
}
