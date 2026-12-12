import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connectedReferrals } from './referrals.ts'

const id = crypto.randomUUID()
const code = crypto.randomUUID()
const row = {
  flyer_id: id, title: 'Market', starts_at: '2026-12-12T18:00Z', ends_at: '2026-12-12T20:00Z',
  guests: 6, joined_by_invite: true,
}

test('connected referrals are lazy, provide no simulation and send no account or score', async () => {
  const calls: unknown[] = []
  const db = connectedReferrals(async (name, args) => {
    calls.push([name, args])
    const data = name === 'my_referrals' ? [row] : name === 'create_referral' ? code : 'accepted'
    return { data, error: null }
  })
  assert.equal('simulateGuest' in db, false)
  assert.equal(calls.length, 0)
  assert.equal(await db.createInvite(id), code)
  assert.equal(await db.acceptInvite(id, code), 'accepted')
  assert.deepEqual(await db.listMyReferrals(), [{
    flyerId: id, title: row.title, startsAt: row.starts_at, endsAt: row.ends_at, guests: 6, joinedByInvite: true,
  }])
  assert.deepEqual(calls, [
    ['create_referral', { p_flyer_id: id }],
    ['accept_referral', { p_flyer_id: id, p_code: code }],
    ['my_referrals', undefined],
    ['my_referral_presence', undefined],
  ])
})

test('S6 verified guest counts attach to the matching occurrence', async () => {
  const db = connectedReferrals(async (name) => ({
    data: name === 'my_referrals' ? [row]
      : [{ flyer_id: id, starts_at: '2026-12-12T18:00:00+00:00', verified_guests: 2 }, { flyer_id: id, starts_at: '2026-12-11T18:00Z', verified_guests: 9 }],
    error: null,
  }))
  assert.equal((await db.listMyReferrals())?.[0].verifiedGuests, 2)
})

test('a missing RPC, offline connection or invalid response never becomes an award', async () => {
  for (const rpc of [
    async () => ({ data: 'accepted', error: { code: 'PGRST202' } }),
    async () => { throw new Error('offline') },
    async () => ({ data: [{ ...row, guests: -1 }], error: null }),
    async () => ({ data: null, error: null }),
  ]) {
    const db = connectedReferrals(rpc)
    assert.equal(await db.createInvite(id), null)
    assert.equal(await db.acceptInvite(id, code), 'unavailable')
    assert.equal(await db.listMyReferrals(), null)
  }
})

test('no awards is distinct from a failed read, and ineligible does not trigger a fallback write', async () => {
  const db = connectedReferrals(async name => ({ data: name === 'my_referrals' ? [] : 'ineligible', error: null }))
  assert.deepEqual(await db.listMyReferrals(), [])
  assert.equal(await db.acceptInvite(id, code), 'ineligible')
})
