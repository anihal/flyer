import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSeedData } from '../data/seed.ts'
import { nightStops, type PlannedNight } from './nightPlan.ts'
import type { Rsvp } from './types.ts'

const now = new Date('2026-12-12T21:00:00-05:00')
const { flyers, users } = buildSeedData(now)
const [first, second] = flyers
const [me, maya, theo, stranger] = users
const night: PlannedNight = {
  flyerId: first.id, leg: 'pre', partner: { name: 'Bar', neighborhood: null, offer: null, url: '' },
  partnerAt: '2026-12-13T00:45:00Z', partnerTimeLabel: '7:45pm', flyerTimeLabel: '9pm',
  summaryText: '7:45pm drinks at Bar → 9pm Show', suggestLyft: false, endsAt: first.ends_at,
}
const later = { ...night, flyerId: second.id, partnerAt: '2026-12-13T03:00:00Z', endsAt: second.ends_at }

test('keeps the earliest plan for each flyer in partner time order without requiring RSVPs', () => {
  const plan = [later, { ...later, flyerId: first.id }, night]
  assert.deepEqual(nightStops(plan, flyers, [], users, [], null, now), [
    { flyer: first, night, friends: [] },
    { flyer: second, night: later, friends: [] },
  ])
})

test('drops missing flyers and stops where either the plan or the live flyer has ended', () => {
  const end = now.toISOString()
  const plan = [night, { ...later, endsAt: end }, { ...night, flyerId: 'missing' }]
  assert.deepEqual(nightStops(plan, [{ ...first, ends_at: end }, second], [], users, [], me.id, now), [])
})

test('includes each going friend once per stop and excludes self, strangers and interested friends', () => {
  const going: Rsvp = { user_id: maya.id, flyer_id: first.id, status: 'going', created_at: now.toISOString() }
  const rsvps: Rsvp[] = [
    going, going, { ...going, user_id: me.id }, { ...going, user_id: stranger.id },
    { ...going, user_id: theo.id, status: 'interested' }, { ...going, user_id: 'missing' },
    { ...going, user_id: theo.id, flyer_id: second.id },
  ]
  const ids = [me.id, maya.id, maya.id, theo.id, 'missing']
  const stops = nightStops([night, later], flyers, rsvps, users, ids, me.id, now)
  assert.deepEqual(stops.map((s) => s.friends), [[maya], [theo]])
})

test('routes by event start even when a later event has an earlier dining pairing', () => {
  const after = { ...night, leg: 'post' as const, endsAt: first.ends_at, partnerAt: first.ends_at }
  const before = { ...later, partnerAt: '2026-12-13T00:00:00Z' }
  const stops = nightStops([before, after], flyers, [], users, [], null, now)
  assert.deepEqual(stops.map(stop => stop.flyer.id), [first.id, second.id])
})

test('Going automatically adds one active stop, which disappears when the RSVP is removed', () => {
  const going: Rsvp = { user_id: me.id, flyer_id: first.id, status: 'going', created_at: now.toISOString() }
  const rows: Rsvp[] = [
    { ...going, user_id: maya.id }, going, going,
    { ...going, flyer_id: second.id, status: 'interested' },
  ]
  const stops = nightStops([], flyers, rows, users, [maya.id], me.id, now)
  assert.deepEqual(stops, [{ flyer: first, night: null, friends: [maya] }])
  assert.deepEqual(nightStops([], flyers, [rows[0]], users, [maya.id], me.id, now), [])
  assert.deepEqual(nightStops([], flyers, rows, users, [], me.id, new Date(first.ends_at)), [])
})

test('a manual stop keeps its pairing through RSVP and cancellation', () => {
  const going: Rsvp = { user_id: me.id, flyer_id: first.id, status: 'going', created_at: now.toISOString() }
  const saved = [{ flyer: first, night, friends: [] }]
  assert.deepEqual(nightStops([night], flyers, [going], users, [], me.id, now), saved)
  assert.deepEqual(nightStops([night], flyers, [], users, [], me.id, now), saved)
})
