import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSeedData } from '../data/seed.ts'
import { neighborhoodBadges, neighborhoodFor } from './rewards.ts'

const { flyers } = buildSeedData(new Date('2026-12-11T21:00:00-05:00'))

test('two Lower East Side nights earn two nights on one badge', () => {
  const tomorrow = { ...flyers[1], starts_at: '2026-12-12T21:00:00-05:00' }
  assert.deepEqual(neighborhoodBadges([flyers[0], tomorrow]), [
    { neighborhood: 'Lower East Side', nights: 2 },
  ])
})

test('a late stop after midnight counts toward the same NYC night', () => {
  const late = { ...flyers[1], starts_at: '2026-12-12T02:00:00-05:00' }
  assert.deepEqual(neighborhoodBadges([flyers[0], late]), [
    { neighborhood: 'Lower East Side', nights: 1 },
  ])
})

test('a flyer outside the neighborhood boxes is ignored', () => {
  const uptown = { ...flyers[0], lat: 40.81, lng: -73.95 }
  assert.deepEqual(neighborhoodBadges([uptown]), [])
})

test('all seed locations belong to one of eight neighborhoods', () => {
  assert.equal(neighborhoodBadges(flyers).length, 8)
  for (const flyer of flyers) {
    assert.equal(neighborhoodBadges([flyer]).length, 1, flyer.title)
  }
})

test('neighborhoods include south and west edges and exclude north and east edges', () => {
  assert.equal(neighborhoodFor({ lat: 40.713, lng: -73.993 }), 'Lower East Side')
  assert.equal(neighborhoodFor({ lat: 40.724, lng: -73.993 }), 'East Village')
  assert.equal(neighborhoodFor({ lat: 40.724, lng: -73.973 }), null)
  assert.equal(neighborhoodFor({ lat: 40.735, lng: -73.99 }), null)
})
