import assert from 'node:assert/strict'
import test from 'node:test'
import { claimDrop, publishDrop, recordPresence, reverseClaim, seedInventory, seedPresence, withinPresenceWindow } from './localYield.ts'
import type { LocalYieldState } from './localYield.ts'
import type { Flyer } from './types.ts'

const now = new Date('2026-12-12T23:00:00Z')
const flyer: Flyer = {
  id: 'f', title: 'Drop', description: null, vibe: 'food', lat: 40.72, lng: -73.99, address: null,
  starts_at: '2026-12-12T22:30:00Z', ends_at: '2026-12-13T01:00:00Z', image_url: null,
  source: 'user', source_url: null, created_by: null, boosted: true,
}
function state(capacity = 2): LocalYieldState {
  return { inventory: [{ ...seedInventory([flyer])[0], capacity, claimed_count: 0 }], presence: [], claims: new Set() }
}

test('claims stop at capacity and once per person', () => {
  const s = state(2)
  assert.equal(claimDrop(s, 'a', flyer, now), 'completed')
  assert.equal(claimDrop(s, 'a', flyer, now), 'already_claimed')
  assert.equal(claimDrop(s, 'b', flyer, now), 'completed')
  assert.equal(claimDrop(s, 'c', flyer, now), 'sold_out')
  assert.equal(claimDrop(s, 'c', { ...flyer, id: 'other' }, now), 'unavailable')
  assert.equal(s.presence.filter((p) => p.method === 'checkout').length, 2)
})

test('reversal frees the seat and revokes checkout presence once', () => {
  const s = state(1)
  claimDrop(s, 'a', flyer, now)
  assert.ok(reverseClaim(s, 'a', 'f', now))
  assert.ok(!reverseClaim(s, 'a', 'f', now))
  assert.equal(s.inventory[0].claimed_count, 0)
  assert.ok(s.presence[0].revoked_at)
  assert.equal(recordPresence(s, 'a', flyer, 'pos_spend', now), 'verified')
})

test('presence window runs from 30 minutes before start to 60 after the end, and is idempotent', () => {
  assert.ok(withinPresenceWindow(flyer, new Date('2026-12-12T22:00:00Z')))
  assert.ok(!withinPresenceWindow(flyer, new Date('2026-12-12T21:59:00Z')))
  assert.ok(withinPresenceWindow(flyer, new Date('2026-12-13T02:00:00Z')))
  const s = state()
  assert.equal(recordPresence(s, 'a', flyer, 'pos_spend', new Date('2026-12-13T02:01:00Z')), 'out_of_window')
  assert.equal(recordPresence(s, 'a', flyer, 'pos_spend', now), 'verified')
  assert.equal(recordPresence(s, 'a', flyer, 'venue_code', now), 'duplicate')
})

test('seeded inventory is deterministic and seeded presence covers only live friend plans', () => {
  assert.deepEqual(seedInventory([flyer]), seedInventory([flyer]))
  assert.equal(seedInventory([{ ...flyer, boosted: false }]).length, 0)
  const rsvps = [{ user_id: 'friend', flyer_id: 'f', status: 'going' as const, created_at: '' }, { user_id: 'stranger', flyer_id: 'f', status: 'going' as const, created_at: '' }]
  assert.deepEqual(seedPresence([flyer], rsvps, ['friend'], now).map((p) => p.user_id), ['friend'])
})

test('publishing creates a boosted drop with its own inventory', () => {
  const s = state()
  const drop = publishDrop(s, { title: 'Flash', merchantName: 'M', perkLabel: 'Perk', capacity: 5, minutes: 60, vibe: 'food', lat: 40.72, lng: -73.99 }, now)
  assert.ok(drop.boosted)
  assert.equal(s.inventory.at(-1)?.capacity, 5)
})
