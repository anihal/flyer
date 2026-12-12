import assert from 'node:assert/strict'
import test from 'node:test'
import { createLocalBackend } from './local.ts'
import { nightKey } from '../time.ts'

test('going history includes ended locations and follows RSVP changes', async () => {
  const now = new Date('2026-12-11T21:07:00-05:00')
  const backend = createLocalBackend(now)
  const past = await backend.listMyGoingVisits()
  assert.equal(past.length, 3)
  assert.ok(past.every(visit => Date.parse(visit.starts_at) < now.getTime()))
  assert.deepEqual(past.map(visit => nightKey(new Date(visit.starts_at))), await backend.listMyGoingNights())
  const [{ id, starts_at, lat, lng }] = await backend.listActiveFlyers(now)
  await backend.setRsvp(id, 'interested')
  assert.deepEqual(await backend.listMyGoingVisits(), past)
  await backend.setRsvp(id, 'going')
  assert.deepEqual(await backend.listMyGoingVisits(), [...past, { starts_at, lat, lng }])
  await backend.setRsvp(id, null)
  assert.deepEqual(await backend.listMyGoingVisits(), past)
})

test('an invalid saved start cannot break the profile streak', async () => {
  const now = new Date('2026-12-11T21:07:00-05:00')
  const backend = createLocalBackend(now)
  const before = await backend.listMyGoingVisits()
  const [flyer] = await backend.listActiveFlyers(now)
  const corrupt = await backend.createFlyer({ ...flyer, starts_at: 'bad timestamp' })
  await backend.setRsvp(corrupt.id, 'going')
  assert.deepEqual(await backend.listMyGoingVisits(), before)
})
