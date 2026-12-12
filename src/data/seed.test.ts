import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildSeedData, DEMO_ME_ID, SEED_USER_IDS } from './seed.ts'
import { VIBES } from '../lib/types.ts'
import { isActive, isHappeningNow, isStartingSoon, nightKey, nyDateParts } from '../lib/time.ts'
import { computeStreak } from '../lib/streak.ts'
import { WALK_RADIUS_M } from '../lib/filters.ts'
import { distanceMeters, FALLBACK_LOCATION } from '../lib/geo.ts'

const NOW = new Date('2026-12-11T21:07:00-05:00')
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/

test('buildSeedData is deterministic', () => {
  assert.deepEqual(buildSeedData(NOW), buildSeedData(NOW))
})

test('ids are unique v4-shaped uuids', () => {
  const d = buildSeedData(NOW)
  const ids = [...d.users, ...d.flyers, ...d.crawls].map((x) => x.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ids) assert.match(id, UUID_V4)
  assert.deepEqual(SEED_USER_IDS, d.users.map((u) => u.id))
  assert.equal(DEMO_ME_ID, d.users[0].id)
})

test('flyer counts make the map look alive', () => {
  const { flyers } = buildSeedData(NOW)
  assert.ok(flyers.filter((f) => isHappeningNow(f, NOW)).length >= 8)
  assert.ok(flyers.filter((f) => isStartingSoon(f, NOW, 60)).length >= 8)
  assert.ok(flyers.filter((f) => isActive(f, NOW)).length >= 28)
  const near = flyers.filter(
    (f) => isActive(f, NOW) && distanceMeters(FALLBACK_LOCATION, { lng: f.lng, lat: f.lat }) <= WALK_RADIUS_M,
  )
  assert.ok(near.length >= 8)
  const boosted = flyers.filter((f) => f.boosted).length
  assert.ok(boosted >= 3 && boosted <= 4)
})

test('vibes and windows are valid', () => {
  for (const f of buildSeedData(NOW).flyers) {
    assert.ok((VIBES as readonly string[]).includes(f.vibe))
    assert.ok(Date.parse(f.ends_at) > Date.parse(f.starts_at))
  }
})

test('references point at existing rows', () => {
  const d = buildSeedData(NOW)
  const userIds = new Set(d.users.map((u) => u.id))
  const flyerById = new Map(d.flyers.map((f) => [f.id, f]))
  const crawlIds = new Set(d.crawls.map((c) => c.id))
  for (const f of d.flyers) assert.ok(f.created_by === null || userIds.has(f.created_by))
  for (const r of d.rsvps) assert.ok(userIds.has(r.user_id) && flyerById.has(r.flyer_id))
  const rsvpKeys = d.rsvps.map((r) => `${r.user_id}|${r.flyer_id}`)
  assert.equal(new Set(rsvpKeys).size, rsvpKeys.length)
  for (const fr of d.friendships) assert.ok(userIds.has(fr.user_id) && userIds.has(fr.friend_id))
  for (const s of d.crawlStops) {
    assert.ok(crawlIds.has(s.crawl_id))
    const flyer = flyerById.get(s.flyer_id)
    assert.ok(flyer && isActive(flyer, NOW))
  }
})

test('crawls have 3-4 stops with ETAs 45 minutes apart', () => {
  const d = buildSeedData(NOW)
  assert.equal(d.crawls.length, 2)
  for (const c of d.crawls) {
    const stops = d.crawlStops.filter((s) => s.crawl_id === c.id).sort((a, b) => a.position - b.position)
    assert.ok(stops.length >= 3 && stops.length <= 4)
    for (let i = 1; i < stops.length; i++) {
      assert.equal(Date.parse(stops[i].eta as string) - Date.parse(stops[i - 1].eta as string), 45 * 60_000)
    }
  }
})

test('demo user has 5 friends and 8 users exist', () => {
  const d = buildSeedData(NOW)
  assert.equal(d.users.length, 8)
  assert.equal(d.friendships.filter((f) => f.user_id === DEMO_ME_ID).length, 5)
})

function streakAt(now: Date): number {
  const d = buildSeedData(NOW)
  const ended = new Map(d.flyers.filter((f) => !isActive(f, now)).map((f) => [f.id, f]))
  const keys = d.rsvps
    .filter((r) => r.user_id === DEMO_ME_ID && r.status === 'going' && ended.has(r.flyer_id))
    .map((r) => nightKey(new Date(ended.get(r.flyer_id)!.starts_at)))
  return computeStreak(keys, now)
}

test('demo streak is 3 at 9:07pm and at 2am the next day', () => {
  assert.equal(streakAt(NOW), 3)
  assert.equal(streakAt(new Date('2026-12-12T02:00:00-05:00')), 3)
})

test('a friend of the demo user is going to a flyer happening now', () => {
  const d = buildSeedData(NOW)
  const friends = new Set(d.friendships.filter((f) => f.user_id === DEMO_ME_ID).map((f) => f.friend_id))
  const nowIds = new Set(d.flyers.filter((f) => isHappeningNow(f, NOW)).map((f) => f.id))
  assert.ok(d.rsvps.some((r) => friends.has(r.user_id) && r.status === 'going' && nowIds.has(r.flyer_id)))
})

test('past flyers start at 9pm ET across a DST change', () => {
  const march = new Date('2026-03-10T12:00:00-04:00')
  const d = buildSeedData(march)
  const past = d.flyers.filter((f) => !isActive(f, march))
  assert.equal(past.length, 3)
  for (const f of past) assert.equal(nyDateParts(new Date(f.starts_at)).hour, 21)
  // Nights on both sides of the 2026-03-08 change use different UTC offsets.
  const utcHours = new Set(past.map((f) => new Date(f.starts_at).getUTCHours()))
  assert.equal(utcHours.size, 2)
})
