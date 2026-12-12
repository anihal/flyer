import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSeedData, SEED_USER_IDS } from '../data/seed.ts'
import { friendActivity } from './friendActivity.ts'
import type { Rsvp } from './types.ts'

const now = new Date('2026-12-12T21:00:00-05:00')
const [me, maya, theo, stranger] = SEED_USER_IDS
const friends = [theo, maya]
const [post, later] = buildSeedData(now).flyers
const web = { ...later, created_by: null }
const going: Rsvp = { user_id: maya, flyer_id: post.id, status: 'going', created_at: now.toISOString() }

test('duplicate refreshes collapse by friend and flyer with posts taking precedence', () => {
  const other = { ...going, user_id: theo }
  assert.deepEqual(friendActivity([post, post], friends, me, [going, other, other], now), [
    { kind: 'posted', userId: maya, flyerId: post.id },
    { kind: 'going', userId: theo, flyerId: post.id },
  ])
})

test('a missing author allows friend plans and removing the RSVP clears the plan', () => {
  const plan = { ...going, flyer_id: web.id }
  assert.deepEqual(friendActivity([web], friends, me, [plan], now), [
    { kind: 'going', userId: maya, flyerId: web.id },
  ])
  assert.deepEqual(friendActivity([web], friends, me, [], now), [])
  assert.deepEqual(friendActivity([web], friends, me, [{ ...plan, status: 'interested' }], now), [])
})

test('excludes self, strangers, expired events and plans for missing flyers', () => {
  const flyers = [{ ...post, created_by: me }, { ...later, created_by: stranger }]
  const plans = [{ ...going, user_id: me }, { ...going, user_id: stranger }, { ...going, flyer_id: 'missing' }]
  assert.deepEqual(friendActivity(flyers, [...friends, me], me, plans, now), [])
  assert.deepEqual(friendActivity([post], friends, me, [going], new Date(post.ends_at)), [])
})

test('sorts by event start then flyer and friend IDs, independent of input order', () => {
  const earlier = { ...post, id: 'z', starts_at: new Date(Date.parse(post.starts_at) - 60000).toISOString() }
  const tied = { ...later, starts_at: post.starts_at }
  const rows = friendActivity([tied, post, earlier], friends, me, [{ ...going, flyer_id: tied.id }], now)
  assert.deepEqual(rows.map(row => [row.flyerId, row.userId]), [
    [earlier.id, maya], [post.id, maya], [tied.id, maya], [tied.id, theo],
  ])
})
