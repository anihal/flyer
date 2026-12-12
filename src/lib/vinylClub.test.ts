import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSeedData } from '../data/seed.ts'
import { hasVinylClub } from './vinylClub.ts'

test('only the active Rooftop Vinyl Night by its original creator carries the club', () => {
  const now = new Date('2026-12-12T21:00:00Z')
  const matches = buildSeedData(now).flyers.filter(f => hasVinylClub(f, now))
  assert.deepEqual(matches.map(f => f.title), ['Rooftop Vinyl Night'])
  const [flyer] = matches
  assert.equal(hasVinylClub({ ...flyer, created_by: null }, now), false)
  assert.equal(hasVinylClub({ ...flyer, source: 'web' }, now), false)
  assert.equal(hasVinylClub({ ...flyer, boosted: true }, now), false)
  assert.equal(hasVinylClub(flyer, new Date(flyer.ends_at)), false)
})
