import assert from 'node:assert/strict'
import test from 'node:test'
import { DJ_ID, TONY_ID } from '../../data/demoNight.ts'
import { selectSessionBackend } from './index.ts'
import { createSupabaseBackend } from './supabase.ts'

test('only an admin-tagged session gets scripted data, with real logout and no live payment token', async t => {
  t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
    const path = new URL(input).pathname
    if (path === '/auth/v1/logout') return new Response(null, { status: 204 })
    assert.equal(path, '/auth/v1/token')
    const { email } = JSON.parse(String(init.body))
    const persona = email.split('@')[0]
    const user = {
      id: email, user_metadata: { flyer_persona: 'tony' },
      app_metadata: { flyer_persona: persona },
    }
    return Response.json({ access_token: 'test', refresh_token: 'test', expires_in: 3600, user })
  })
  const base = createSupabaseBackend('https://personas.invalid', 'test')
  const auth = base.auth!
  await auth.signIn('ordinary@example.org', 'password')
  assert.equal(selectSessionBackend(base, await auth.persona()), base)
  for (const [role, id] of [['tony', TONY_ID], ['dj', DJ_ID]]) {
    await auth.signIn(`${role}@example.org`, 'password')
    const session = selectSessionBackend(base, await auth.persona())
    assert.equal(session.mode, 'local')
    assert.equal((await session.me()).id, id)
    assert.equal(session.accessToken, undefined)
    await session.auth!.signOut()
    assert.equal(await auth.isGuest(), true)
    assert.equal(selectSessionBackend(base, await auth.persona()), base)
  }
})
