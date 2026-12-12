import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recommendFlyers } from './recommendations.ts'
import { FALLBACK_LOCATION as origin } from './geo.ts'
import type { Vibe } from './types.ts'

function flyer(id: string, offset: number, vibe: Vibe = 'art', hour = 18) {
  return { id, vibe, lat: origin.lat + offset, lng: origin.lng, starts_at: `2026-12-12T${hour}:00:00-05:00` }
}

test('friends rank first, with preferred vibes breaking ties and only the first reason shown', () => {
  const flyers = [flyer('near', 0), flyer('friend', 0.01), flyer('vibe', 0.02, 'food'), flyer('both', 0.03, 'food')]
  const picks = recommendFlyers(flyers, new Set(['food']), new Set(['both', 'friend', 'filtered']), origin)
  assert.deepEqual(picks, [
    { id: 'both', reason: 'friends' },
    { id: 'friend', reason: 'friends' },
    { id: 'vibe', reason: 'vibe' },
  ])
  assert.deepEqual(flyers.map((f) => f.id), ['near', 'friend', 'vibe', 'both'])
})

test('no preferences ranks by distance, start time, then original order, skipping duplicate IDs', () => {
  const flyers = [flyer('far', 0.03), flyer('late', 0.01, 'art', 19), flyer('z', 0.01), flyer('a', 0.01)]
  assert.deepEqual(recommendFlyers([...flyers, flyers[2]], new Set(), new Set(), origin), [
    { id: 'z', reason: 'nearby' },
    { id: 'a', reason: 'nearby' },
    { id: 'late', reason: 'nearby' },
  ])
})

test('empty results stay empty', () => {
  assert.deepEqual(recommendFlyers([], new Set(['art']), new Set(['missing']), origin), [])
})
