import assert from 'node:assert/strict'
import test from 'node:test'
import { checkVenueCode, handleOsHook, hmacHex, parseDrop, venueCode } from './neighborhoodOs.ts'

const now = new Date('2026-12-12T20:00:00Z')
const FLYER = '11111111-2222-4333-8444-555555555555'
const secrets = { os: 'os-secret', partner: 'partner', venue: 'venue-secret' }
const drop = {
  triggerId: 't-1', title: 'Flash Supper', merchantName: 'Test Kitchen', perkLabel: 'Free dessert', vibe: 'food',
  lat: 40.72, lng: -73.99, capacity: 12, startsAt: '2026-12-12T23:00:00Z', endsAt: '2026-12-13T01:00:00Z',
}

function deps(answers: Record<string, unknown> = {}) {
  const calls: [string, Record<string, unknown>][] = []
  return {
    calls, secrets, now: () => now,
    userIdFromToken: async (t: string) => (t === 'good' ? 'user-1' : null),
    rpc: async (fn: string, args: Record<string, unknown>) => { calls.push([fn, args]); return { data: answers[fn] ?? null, error: null } },
  }
}
function signed(body: unknown, sig?: string) {
  const raw = JSON.stringify(body)
  return new Request('http://x/api/neighborhood-os-hook', { method: 'POST', body: raw, headers: { 'x-bilt-os-signature': sig ?? hmacHex(secrets.os, raw) } })
}

test('rejects unsigned operator events with 401', async () => {
  const d = deps()
  assert.equal((await handleOsHook(signed({ type: 'yield.drop.created', data: drop }, 'bad'), d)).status, 401)
  assert.equal(d.calls.length, 0)
})

test('upserts a signed yield drop, and the partner key also works for the Partner Console', async () => {
  const d = deps({ upsert_merchant_drop: FLYER })
  const res = await handleOsHook(signed({ type: 'yield.drop.created', data: drop }), d)
  assert.deepEqual(await res.json(), { flyerId: FLYER })
  assert.equal(d.calls[0][1].p_capacity, 12)
  const console = new Request('http://x', { method: 'POST', body: JSON.stringify({ type: 'yield.drop.updated', data: drop }), headers: { 'x-partner-key': 'partner' } })
  assert.equal((await handleOsHook(console, d)).status, 200)
  const fake = new Request('http://x', { method: 'POST', body: JSON.stringify({ type: 'presence.pos.verified', data: {} }), headers: { 'x-partner-key': 'partner' } })
  assert.equal((await handleOsHook(fake, d)).status, 401)
})

test('validates drops', () => {
  assert.ok(parseDrop(drop, now))
  assert.equal(parseDrop({ ...drop, capacity: 0 }, now), null)
  assert.equal(parseDrop({ ...drop, lat: 34 }, now), null)
  assert.equal(parseDrop({ ...drop, endsAt: '2026-12-12T19:00:00Z' }, now), null)
  assert.equal(parseDrop({ ...drop, vibe: 'rave' }, now), null)
})

test('POS presence resolves an opted-in alias and is idempotent on the reference', async () => {
  const alias = 'a'.repeat(64)
  const d = deps({ user_for_alias: 'user-1', record_presence: 'verified' })
  const event = { type: 'presence.pos.verified', data: { aliasHash: alias, flyerId: FLYER, externalRef: 'txn-9' } }
  assert.deepEqual(await (await handleOsHook(signed(event), d)).json(), { outcome: 'verified' })
  assert.deepEqual(d.calls[1], ['record_presence', { p_user_id: 'user-1', p_flyer_id: FLYER, p_method: 'pos_spend', p_external_ref: 'pos_spend:txn-9' }])
  const unlinked = deps()
  assert.deepEqual(await (await handleOsHook(signed(event), unlinked)).json(), { outcome: 'unlinked' })
})

test('venue codes rotate every five minutes and accept the previous window', () => {
  const code = venueCode(secrets.venue, FLYER, now)
  assert.match(code, /^\d{6}$/)
  assert.ok(checkVenueCode(secrets.venue, FLYER, code, new Date(now.getTime() + 5 * 60_000)))
  assert.ok(!checkVenueCode(secrets.venue, FLYER, code, new Date(now.getTime() + 11 * 60_000)))
  assert.ok(!checkVenueCode(secrets.venue, FLYER, 'abc', now))
})

test('venue check-in needs a signed-in caller and a valid code', async () => {
  const d = deps({ record_presence: 'verified' })
  const req = (token: string, code: string) => new Request('http://x', {
    method: 'POST', body: JSON.stringify({ type: 'presence.venue_code', flyerId: FLYER, code }), headers: token ? { authorization: `Bearer ${token}` } : {},
  })
  const code = venueCode(secrets.venue, FLYER, now)
  assert.equal((await handleOsHook(req('', code), d)).status, 401)
  assert.deepEqual(await (await handleOsHook(req('good', '000000' === code ? '111111' : '000000'), d)).json(), { outcome: 'invalid_code' })
  assert.deepEqual(await (await handleOsHook(req('good', code), d)).json(), { outcome: 'verified' })
  assert.equal(d.calls.length, 1)
})
