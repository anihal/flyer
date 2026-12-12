import assert from 'node:assert/strict'
import test from 'node:test'
import { activeBounceBacks } from './bounceBack.ts'
import { isVerified, newlyVerifiedFriend, presenceState, verifiedUserIds } from './presence.ts'
import { settledSplit } from './referralRewards.ts'
import type { DropInventory, PresenceProof } from './types.ts'

const proof = (user_id: string, flyer_id = 'f', revoked_at: string | null = null): PresenceProof =>
  ({ user_id, flyer_id, method: 'pos_spend', verified_at: '2026-12-12T23:00:00Z', revoked_at })

test('maps RSVP and proof to presence states', () => {
  assert.equal(presenceState(undefined, undefined), 'none')
  assert.equal(presenceState({ status: 'interested' }, undefined), 'none')
  assert.equal(presenceState({ status: 'going' }, undefined), 'going')
  assert.equal(presenceState({ status: 'going' }, { revoked_at: null }), 'verified')
  assert.equal(presenceState({ status: 'going' }, { revoked_at: '2026-12-12T23:30:00Z' }), 'revoked')
})

test('verified sets ignore revoked proofs', () => {
  const rows = [proof('a'), proof('b', 'f', 'x'), proof('c', 'g')]
  assert.deepEqual([...verifiedUserIds(rows, 'f')], ['a'])
  assert.ok(isVerified(rows, 'a', 'f'))
  assert.ok(!isVerified(rows, 'b', 'f'))
  assert.ok(!isVerified(rows, null, 'f'))
})

test('detects a friend flipping to verified, including after a revocation', () => {
  assert.equal(newlyVerifiedFriend([], [proof('stranger')], ['a']), null)
  assert.equal(newlyVerifiedFriend([proof('a')], [proof('a')], ['a']), null)
  assert.equal(newlyVerifiedFriend([proof('a', 'f', 'x')], [proof('a')], ['a'])?.user_id, 'a')
})

test('points settle on verified guests and keep the squad thresholds and guest cap', () => {
  const row = { flyerId: 'plain', guests: 5, joinedByInvite: false }
  assert.deepEqual(settledSplit(row, false), { settledPoints: 0, pendingPoints: 5 * 25 + 150, verifiedGuests: 0 })
  assert.equal(settledSplit({ ...row, verifiedGuests: 3 }, false).settledPoints, 3 * 25 + 50)
  assert.equal(settledSplit({ ...row, verifiedGuests: 5 }, false).pendingPoints, 0)
  assert.equal(settledSplit({ ...row, guests: 7, verifiedGuests: 9 }, false).settledPoints, 5 * 25 + 150)
  const guest = { flyerId: 'plain', guests: 0, joinedByInvite: true }
  assert.equal(settledSplit(guest, false).pendingPoints, 25)
  assert.equal(settledSplit(guest, true).settledPoints, 25)
})

test('bounce-back perks last 14 days and vanish on revocation', () => {
  const inv = new Map<string, DropInventory>([['f', { flyer_id: 'f', capacity: 5, claimed_count: 1, reserved_count: 0, unit_price_cents: 100, perk_label: '20% off', merchant_name: 'Kitchen' }]])
  const now = new Date('2026-12-13T00:00:00Z')
  assert.deepEqual(activeBounceBacks([proof('me')], inv, 'me', now), [{ flyerId: 'f', merchantName: 'Kitchen', perkLabel: '20% off', expiresAt: '2026-12-26T23:00:00.000Z' }])
  assert.deepEqual(activeBounceBacks([proof('me')], inv, 'me', new Date('2026-12-26T23:00:00Z')), [])
  assert.deepEqual(activeBounceBacks([proof('me', 'f', 'x')], inv, 'me', now), [])
  assert.deepEqual(activeBounceBacks([proof('me', 'g')], inv, 'me', now), [])
  assert.deepEqual(activeBounceBacks([proof('other')], inv, 'me', now), [])
})
