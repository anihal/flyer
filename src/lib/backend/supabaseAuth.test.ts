import assert from 'node:assert/strict'
import test from 'node:test'
import { createSupabaseBackend } from './supabase.ts'

test('guest discovery reads public RSVPs without creating a session or querying private data', async t => {
  const requests: URL[] = []
  const row = { user_id: 'host', flyer_id: 'show', status: 'going', created_at: '2026-12-12' }
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    requests.push(new URL(input))
    return Response.json([row])
  })
  const backend = createSupabaseBackend('https://guest.invalid', 'test')
  assert.equal(await backend.auth?.isGuest(), true)
  assert.deepEqual(await backend.me(), { id: '', name: 'Guest', avatar_url: null })
  assert.deepEqual(await backend.listFriendIds(), [])
  assert.deepEqual(await backend.listMyGoingVisits(), [])
  assert.deepEqual(await backend.listHosted(), [])
  const flyer = {
    title: 'Jazz', description: null, vibe: 'music', address: null, lat: 40, lng: -73,
    starts_at: '2026-12-12T20:00Z', ends_at: '2026-12-12T21:00Z', image_url: null,
  } as const
  await assert.rejects(backend.createFlyer(flyer), /Sign in/)
  await assert.rejects(backend.editFlyer('show', flyer), /Sign in/)
  assert.equal(await backend.accessToken?.(), null)
  assert.equal(await backend.listMyReferrals(), null)
  await assert.rejects(backend.setRsvp('show', 'going'), /Sign in/)
  await assert.rejects(backend.setDisplayName('Name'), /Sign in/)
  await assert.rejects(backend.joinCrawl('crawl'), /Sign in/)
  assert.deepEqual(await backend.listRsvps(), [row])
  assert.equal(requests.length, 1)
  assert.equal(requests[0].pathname, '/rest/v1/rsvps')
  assert.ok(requests[0].searchParams.has('flyers.ends_at'))
  assert.ok(!requests[0].searchParams.has('user_id'))
})

test('confirmation, sign-in, account changes and local logout update identity exactly once', async t => {
  const profiles: string[] = []
  t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
    const url = new URL(input)
    if (url.pathname === '/auth/v1/signup') return Response.json({ id: 'pending' })
    if (url.pathname === '/auth/v1/token') {
      const { email } = JSON.parse(String(init.body))
      return Response.json({
        access_token: 'test', refresh_token: 'test', expires_in: 3600, user: { id: email },
      })
    }
    if (url.pathname === '/auth/v1/logout' && url.searchParams.get('scope') === 'local') {
      return new Response(null, { status: 204 })
    }
    if (url.pathname === '/rest/v1/users') {
      if (init.method === 'POST') return new Response(null, { status: 201 })
      const id = url.searchParams.get('id')!.slice(3)
      profiles.push(id)
      return Response.json({ id, name: id, avatar_url: null })
    }
    return new Response(null, { status: 400 })
  })
  const backend = createSupabaseBackend('https://accounts.invalid', 'test')
  const auth = backend.auth!
  let changes = 0
  const unsubscribe = auth.onChange(() => { changes++ })
  assert.equal(await auth.signUp('pending@example.org', 'password'), 'confirm')
  assert.equal(await auth.isGuest(), true)
  assert.equal(changes, 0)
  for (const email of ['a@example.org', 'b@example.org']) {
    await auth.signIn(email, 'password')
    assert.equal(await auth.isGuest(), false)
    const users = await Promise.all([backend.me(), backend.me()])
    assert.deepEqual(users.map(user => user.id), [email, email])
  }
  assert.deepEqual(profiles, ['a@example.org', 'b@example.org'])
  assert.equal(changes, 2)
  await auth.signOut()
  assert.equal((await backend.me()).id, '')
  assert.equal(changes, 3)
  unsubscribe()
  await auth.signIn('a@example.org', 'password')
  assert.equal(changes, 3)
})

test('legacy anonymous sessions keep their profile, hosting history and membership token', async t => {
  const profile = { id: 'legacy', name: 'Original', avatar_url: null }
  t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
    const url = new URL(input)
    if (url.pathname === '/auth/v1/token') {
      return Response.json({
        access_token: 'legacy-token', refresh_token: 'test', expires_in: 3600,
        user: { id: profile.id, is_anonymous: true },
      })
    }
    if (url.pathname === '/rest/v1/users') {
      if (init.method === 'POST') return new Response(null, { status: 201 })
      if (url.searchParams.get('id') === 'eq.legacy') return Response.json(profile)
    }
    if (url.pathname === '/rest/v1/flyers' && url.searchParams.get('created_by') === 'eq.legacy') {
      return Response.json([{ id: 'show' }])
    }
    return new Response(null, { status: 400 })
  })
  const backend = createSupabaseBackend('https://legacy.invalid', 'test')
  const auth = backend.auth!
  assert.equal(await auth.isAnonymous(), false)
  // Supply a legacy session through the mocked token response.
  await auth.signIn('legacy@example.org', 'password')
  assert.equal(await auth.isAnonymous(), true)
  assert.equal(await auth.isGuest(), false)
  assert.deepEqual(await backend.me(), profile)
  assert.deepEqual(await backend.listHosted(), [{ id: 'show' }])
  assert.equal(await backend.accessToken?.(), 'legacy-token')
})
