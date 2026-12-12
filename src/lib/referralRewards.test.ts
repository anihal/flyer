import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SPONSORED_FLYER_IDS, eventPoints, guestPoints, hostPoints, isSponsoredFlyer } from './referralRewards.ts'

const ORDINARY = '00000000-0000-4000-8000-020000000036'
const SPONSORED = '00000000-0000-4000-8000-020000000037'

test('the sponsored list is exactly the eight D10 sponsor events', () => {
  assert.deepEqual([...SPONSORED_FLYER_IDS].map((id) => id.slice(-2)), ['37', '45', '54', '63', '72', '81', '89', '98'])
  assert.equal(isSponsoredFlyer(SPONSORED), true)
  assert.equal(isSponsoredFlyer(ORDINARY), false)
  assert.equal(isSponsoredFlyer(' ' + SPONSORED), false)
})

test('host points for 0 to 6 guests at an ordinary event', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((n) => hostPoints(n, false)), [0, 25, 50, 125, 150, 275, 275])
})

test('host points for 0 to 6 guests at a sponsored event', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((n) => hostPoints(n, true)), [0, 50, 100, 200, 250, 400, 400])
})

test('plan examples: 3 ordinary guests give 125, 5 sponsored guests give 400', () => {
  assert.equal(eventPoints({ flyerId: ORDINARY, guests: 3, joinedByInvite: false }).host, 125)
  assert.equal(eventPoints({ flyerId: SPONSORED, guests: 5, joinedByInvite: false }).host, 400)
})

test('a guest earns once: 25, or 50 when sponsored', () => {
  assert.equal(guestPoints(true, false), 25)
  assert.equal(guestPoints(true, true), 50)
  assert.equal(guestPoints(false, true), 0)
})

test('both sides add up for one event', () => {
  assert.deepEqual(eventPoints({ flyerId: SPONSORED, guests: 3, joinedByInvite: true }), { host: 200, guest: 50, total: 250 })
})

test('a cancellation below a threshold removes the bonus', () => {
  assert.equal(hostPoints(3, false) - hostPoints(2, false), 75)
  assert.equal(hostPoints(5, true) - hostPoints(4, true), 150)
})

test('invalid counts earn nothing', () => {
  for (const n of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(hostPoints(n, false), 0, String(n))
})

test('sharing or opening a link without accepted guests earns nothing', () => {
  assert.deepEqual(eventPoints({ flyerId: SPONSORED, guests: 0, joinedByInvite: false }), { host: 0, guest: 0, total: 0 })
})
