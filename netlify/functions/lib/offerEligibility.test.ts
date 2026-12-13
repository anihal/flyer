import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildDemoNight, SET_ID } from '../../../src/data/demoNight.ts'
import { offersClub } from '../../../src/lib/demoClub.ts'
import { hasVinylClub, VINYL_FLYER } from '../../../src/lib/vinylClub.ts'
import { createCheckout } from './whop.ts'

test('mock creator offers cannot open a real checkout, even on a promoted set', async () => {
  const now = new Date('2026-12-12T18:00:00-05:00')
  const data = buildDemoNight(now)
  const demo = data.flyers.find(f => f.id === SET_ID)!
  assert.equal(demo.boosted, true)
  assert.equal(offersClub(demo, now), true)
  assert.equal(hasVinylClub(demo, now), false)
  const live = data.flyers.find(f => f.id === VINYL_FLYER)!
  assert.equal(hasVinylClub(live, now), true)
  assert.equal(hasVinylClub({ ...live, boosted: true }, now), false)
  let called = false
  await assert.rejects(createCheckout('test', 'order', async () => {
    called = true
    return new Response()
  }, SET_ID), /Offer unavailable/)
  assert.equal(called, false)
})
