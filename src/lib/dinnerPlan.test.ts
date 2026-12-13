import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSeedData } from '../data/seed.ts'
import { activeDinnerIds, dinnerKey, nightStops, parseDinners, toggleSavedDinner } from './nightPlan.ts'
import type { Rsvp } from './types.ts'

const now = new Date('2026-12-12T21:00:00-05:00')
const { flyers, users } = buildSeedData(now)
const [dinner, show] = flyers
const [me] = users

test('private dinner saves round-trip per backend and user, ignoring duplicate or damaged rows', () => {
  assert.notEqual(dinnerKey('local', 'a'), dinnerKey('local', 'b'))
  assert.notEqual(dinnerKey('local', 'a'), dinnerKey('supabase', 'a'))
  const saved = toggleSavedDinner([], dinner, now)
  const restored = parseDinners(JSON.stringify([...saved, ...saved, null, { id: 'bad' }]))
  assert.deepEqual(activeDinnerIds(restored, flyers, now), [dinner.id])
  assert.deepEqual(toggleSavedDinner(restored, dinner, now), [])
  assert.deepEqual(parseDinners('{'), [])
})

test('dinner expires at the original end and cannot transfer to a new occurrence', () => {
  const saved = toggleSavedDinner([], dinner, now)
  const moved = { ...dinner, starts_at: now.toISOString(), ends_at: '2026-12-15T00:00:00Z' }
  assert.deepEqual(activeDinnerIds(saved, [moved], now), [])
  assert.deepEqual(activeDinnerIds(saved, [{ ...dinner, ends_at: moved.ends_at }], new Date(dinner.ends_at)), [])
  assert.deepEqual(activeDinnerIds(saved, [], now), [])
  assert.deepEqual(activeDinnerIds(toggleSavedDinner(saved, moved, now), [moved], now), [dinner.id])
})

test('dinner is a separate mapped stop with or without a matching RSVP', () => {
  const going: Rsvp = { user_id: me.id, flyer_id: show.id, status: 'going', created_at: now.toISOString() }
  const stops = (rows: Rsvp[]) => nightStops([], flyers, rows, users, [], me.id, now, [dinner.id])
  assert.deepEqual(stops([going]).map((stop) => stop.flyer), [dinner, show])
  assert.deepEqual(stops([going, { ...going, flyer_id: dinner.id }]), stops([going]))
  assert.deepEqual(stops([]), [{ flyer: dinner, night: null, friends: [] }])
})
