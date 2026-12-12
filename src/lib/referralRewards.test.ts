import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SPONSORED_FLYER_IDS, eventPoints, guestPoints, hostPoints, isSponsoredFlyer } from './referralRewards.ts'
import { referralRewards, isSponsored, recentRewards } from './referralRewards.ts'

const ordinary = '00000000-0000-4000-8000-020000000001'
const sponsored = '00000000-0000-4000-8000-020000000037'

test('only the eight D10 flyer IDs receive sponsor rates', () => {
  const ids = Array.from({ length: 100 }, (_, n) => `00000000-0000-4000-8000-02${String(n).padStart(10, '0')}`)
  assert.deepEqual(ids.filter(isSponsored).map((id) => Number(id.slice(-2))), [37, 45, 54, 63, 72, 81, 89, 98])
  assert.equal(isSponsored(sponsored.replace('8000', '8001')), false)
})

test('host awards cap at five, both bonuses stack and guest credit is independent', () => {
  const standard = [0, 25, 50, 125, 150, 275, 275]
  const special = [0, 50, 100, 200, 250, 400, 400]
  for (let guests = 0; guests <= 6; guests++) {
    assert.equal(referralRewards(ordinary, guests, false).total, standard[guests])
    assert.equal(referralRewards(ordinary, guests, true).guestPoints, 25)
    const both = referralRewards(sponsored, guests, true)
    assert.equal(both.hostPoints, special[guests])
    assert.equal(both.guestPoints, 50)
    assert.equal(both.total, special[guests] + 50)
  }
})

test('voiding a guest removes the threshold award and restores the next goal', () => {
  assert.equal(referralRewards(ordinary, 5, false).nextBonus, null)
  assert.deepEqual(referralRewards(ordinary, 4, false).nextBonus, { at: 5, points: 100 })
  assert.deepEqual(referralRewards(ordinary, 2, false).nextBonus, { at: 3, points: 50 })
  assert.equal(referralRewards(ordinary, 2, false).bonus, 0)
})

test('invalid counts and merely opening or sharing a link give no host points', () => {
  for (const count of [-1, 2.9, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, 0]) {
    assert.equal(referralRewards(sponsored, count, false).total, 0)
  }
})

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

test('recent rewards combine both roles and exclude revoked or week-old activity', () => {
  const now = new Date('2026-12-12T21:00:00Z')
  const row = { flyerId: ordinary, title: 'Dance', startsAt: '2026-12-05T20:00:00Z',
    endsAt: '2026-12-05T21:00:00.001Z', guests: 3, joinedByInvite: true }
  const result = recentRewards([row, { ...row, flyerId: sponsored, guests: 0 }], now)
  assert.equal(result.total, 200)
  assert.equal(result.events.length, 2)
  assert.deepEqual(recentRewards([], now), { events: [], total: 0 })
  assert.deepEqual(recentRewards([{ ...row, guests: 0, joinedByInvite: false }], now), { events: [], total: 0 })
  assert.deepEqual(recentRewards([row], new Date(now.getTime() + 1)), { events: [], total: 0 })
})
