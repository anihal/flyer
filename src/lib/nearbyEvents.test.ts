import assert from 'node:assert/strict'
import test from 'node:test'
import { buildDemoNight, SET_ID } from '../data/demoNight.ts'
import { nearbyEvents } from './nearbyNight.ts'

test('the venue map includes all walkable pre-show categories beyond five results', () => {
  const now = new Date('2026-12-12T19:00:00-05:00')
  const set = buildDemoNight(now).flyers.find(f => f.id === SET_ID)!
  const shows = Array.from({ length: 8 }, (_, i) => ({
    ...set, id: String(i), lat: set.lat + i * 0.001,
    starts_at: now.toISOString(), ends_at: '2026-12-12T20:40:00-05:00',
  }))
  const late = { ...shows[7], id: 'late', ends_at: '2026-12-12T20:59:00-05:00' }
  const far = { ...shows[0], id: 'far', lat: set.lat + 0.02 }
  const { before } = nearbyEvents(set, [late, far, set, ...shows.toReversed()], now)
  assert.deepEqual(before.map(stop => stop.flyer), shows)
})
