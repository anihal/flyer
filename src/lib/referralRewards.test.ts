import { test } from 'node:test'
import assert from 'node:assert/strict'
import { referralRewards, isSponsored } from './referralRewards.ts'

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
