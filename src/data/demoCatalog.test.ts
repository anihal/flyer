import assert from 'node:assert/strict'
import test from 'node:test'
import { distanceMeters } from '../lib/geo.ts'
import { neighborhoodFor } from '../lib/rewards.ts'
import { isActive, isHappeningNow, isStartingSoon } from '../lib/time.ts'
import { buildDemoData } from './demoCatalog.ts'
import { buildSeedData, DEMO_ME_ID } from './seed.ts'

const now = new Date('2026-12-12T21:14:00-05:00')
const seed = buildSeedData(now)
const data = buildDemoData(now)
const added = data.flyers.slice(seed.flyers.length)

test('catalog preserves every seed row and uses stable new UUIDs after historical IDs', () => {
  for (const key of Object.keys(seed) as (keyof typeof seed)[]) {
    assert.deepEqual(data[key].slice(0, seed[key].length), seed[key])
  }
  const ids = [...data.users, ...data.flyers, ...data.crawls].map(row => row.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-0000-4000-8000-[0-9]{12}$/)
  assert.deepEqual(added.map(f => Number(f.id.slice(-10))), Array.from({ length: 70 }, (_, i) => i + 34))
  const later = buildDemoData(new Date('2026-12-13T02:00:00-05:00'))
  assert.deepEqual(later.flyers.map(f => [f.id, f.title]), data.flyers.map(f => [f.id, f.title]))
})

test('100 active events include eight neighborhoods, shared stalls and varied start times', () => {
  assert.equal(data.flyers.filter(f => isActive(f, now)).length, 100)
  assert.equal(new Set(data.flyers.map(f => f.title)).size, data.flyers.length)
  assert.equal(new Set(added.map(neighborhoodFor)).size, 8)
  assert.ok(added.some(f => isHappeningNow(f, now)))
  assert.ok(added.some(f => isStartingSoon(f, now, 60)))
  assert.ok(new Set(added.map(f => [f.address, f.lat, f.lng].join('|'))).size < added.length)
  for (const f of added) {
    assert.ok(f.address && neighborhoodFor(f), f.title)
    assert.match(f.description ?? '', /demo/i)
    assert.ok(Date.parse(f.starts_at) < Date.parse(f.ends_at))
    assert.ok(data.users.some(u => u.id === f.created_by))
    assert.equal(f.boosted, false)
  }
})

test('eight compact routes span all areas with valid ETAs and friends going on each new route', () => {
  const friends = data.friendships.filter(f => f.user_id === DEMO_ME_ID).map(f => f.friend_id)
  const neighborhoods = new Set<string | null>()
  assert.equal(data.crawls.length, 8)
  for (const route of data.crawls) {
    const stops = data.crawlStops.filter(s => s.crawl_id === route.id)
    assert.ok(stops.length === 3 || stops.length === 4)
    const flyers = stops.map((s, i) => {
      const f = data.flyers.find(row => row.id === s.flyer_id)
      assert.ok(f && s.eta)
      assert.equal(s.position, i)
      assert.ok(f.starts_at <= s.eta && s.eta < f.ends_at, f.title)
      neighborhoods.add(neighborhoodFor(f))
      return f
    })
    for (let i = 1; i < flyers.length; i++) {
      assert.ok(distanceMeters(flyers[i - 1], flyers[i]) < 600, route.title)
      assert.equal(Date.parse(stops[i].eta!) - Date.parse(stops[i - 1].eta!), 45 * 60_000)
    }
    if (!seed.crawls.some(c => c.id === route.id)) {
      assert.ok(data.rsvps.some(r => friends.includes(r.user_id) && r.status === 'going'
        && flyers.some(f => f.id === r.flyer_id)))
    }
  }
  assert.equal(neighborhoods.size, 8)
  for (const r of data.rsvps.slice(seed.rsvps.length)) {
    assert.ok(friends.includes(r.user_id) && added.some(f => f.id === r.flyer_id))
  }
})
