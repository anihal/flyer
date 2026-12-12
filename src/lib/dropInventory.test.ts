import assert from 'node:assert/strict'
import test from 'node:test'
import { formatUrgencyBadge, isSoldOut, parseDropInventory, spotsRemaining } from './dropInventory.ts'

const inv = { flyer_id: 'f', capacity: 12, claimed_count: 6, reserved_count: 2, unit_price_cents: 100, perk_label: 'Perk', merchant_name: 'M' }

test('counts held seats as taken', () => {
  assert.equal(spotsRemaining(inv), 4)
  assert.equal(spotsRemaining({ ...inv, claimed_count: 20 }), 0)
})

test('sold out only with inventory and no seats', () => {
  assert.equal(isSoldOut(undefined), false)
  assert.equal(isSoldOut(inv), false)
  assert.equal(isSoldOut({ ...inv, reserved_count: 6 }), true)
})

test('urgency badge appears at ten seats or fewer', () => {
  assert.equal(formatUrgencyBadge(inv), '4 left')
  assert.equal(formatUrgencyBadge({ ...inv, capacity: 100 }), null)
  assert.equal(formatUrgencyBadge({ ...inv, claimed_count: 10 }), 'Sold out')
  assert.equal(formatUrgencyBadge(undefined), null)
})

test('parses rows and rejects malformed counts', () => {
  assert.deepEqual(parseDropInventory(inv), inv)
  assert.equal(parseDropInventory({ ...inv, capacity: -1 }), null)
  assert.equal(parseDropInventory({ ...inv, perk_label: 3 }), null)
  assert.equal(parseDropInventory(null), null)
})
