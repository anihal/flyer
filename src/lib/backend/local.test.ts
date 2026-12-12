import assert from 'node:assert/strict'
import { afterEach, describe, mock, test } from 'node:test'
import { DEMO_ME_ID, buildSeedData, SEED_USER_IDS } from '../../data/seed.ts'
import { WALK_RADIUS_M } from '../filters.ts'
import { distanceMeters, FALLBACK_LOCATION } from '../geo.ts'
import { createLocalBackend } from './local.ts'
import { pickBackendMode } from './index.ts'
import type { NewFlyer } from '../types.ts'

const NOW = new Date()
const input: NewFlyer = {
  title: 'Test Night',
  description: null,
  vibe: 'music',
  lat: 40.75,
  lng: -73.99,
  address: null,
  starts_at: new Date(NOW.getTime() - 60_000).toISOString(),
  ends_at: new Date(NOW.getTime() + 3_600_000).toISOString(),
  image_url: null,
}

function shimStorage(): Map<string, string> {
  const m = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    },
  })
  return m
}

afterEach(() => {
  mock.timers.reset()
  Reflect.deleteProperty(globalThis, 'localStorage')
})

describe('local backend', () => {
  test('me is the demo user', async () => {
    assert.equal((await createLocalBackend(NOW).me()).id, DEMO_ME_ID)
  })

  test('listActiveFlyers excludes ended flyers', async () => {
    const list = await createLocalBackend(NOW).listActiveFlyers(NOW)
    assert.ok(list.length > 0)
    assert.ok(list.every((f) => Date.parse(f.ends_at) > NOW.getTime()))
  })

  test('setRsvp adds and removes', async () => {
    const b = createLocalBackend(NOW)
    const id = (await b.listActiveFlyers(NOW))[0].id
    const mine = async () => (await b.listRsvps()).filter((r) => r.user_id === DEMO_ME_ID && r.flyer_id === id)
    await b.setRsvp(id, 'going')
    assert.equal((await mine())[0]?.status, 'going')
    await b.setRsvp(id, null)
    assert.equal((await mine()).length, 0)
  })

  test('createFlyer lists a user flyer', async () => {
    const b = createLocalBackend(NOW)
    const f = await b.createFlyer(input)
    assert.equal(f.source, 'user')
    assert.equal(f.created_by, DEMO_ME_ID)
    assert.ok((await b.listActiveFlyers(NOW)).some((x) => x.id === f.id))
  })

  test('persists my flyer and strips blob urls on hydrate', async () => {
    shimStorage()
    const first = createLocalBackend(NOW)
    const f = await first.createFlyer({ ...input, image_url: 'blob:abc' })
    const again = await createLocalBackend(NOW).listActiveFlyers(NOW)
    const found = again.find((x) => x.id === f.id)
    assert.ok(found)
    assert.equal(found.image_url, null)
  })

  test('removing a seed RSVP of mine survives a reload', async () => {
    shimStorage()
    const b = createLocalBackend(NOW)
    const seedMine = (await b.listRsvps()).find((r) => r.user_id === DEMO_ME_ID && r.status === 'going')!
    await b.setRsvp(seedMine.flyer_id, null)
    const again = await createLocalBackend(NOW).listRsvps()
    assert.ok(!again.some((r) => r.user_id === DEMO_ME_ID && r.flyer_id === seedMine.flyer_id))
  })

  test('corrupt or wrong-shape saved data serves seed data', async () => {
    for (const raw of ['{not json', '{"rsvps": 5}', '{"name":null,"flyers":5,"rsvps":[]}']) {
      const m = shimStorage()
      m.set('flyer:local:v1', raw)
      const b = createLocalBackend(NOW)
      assert.equal((await b.me()).id, DEMO_ME_ID)
      assert.ok((await b.listActiveFlyers(NOW)).length > 0)
    }
  })

  test('joinCrawl sets going on every stop', async () => {
    const b = createLocalBackend(NOW)
    const { crawls, stops } = await b.listCrawls()
    await b.joinCrawl(crawls[0].id)
    const mine = (await b.listRsvps()).filter((r) => r.user_id === DEMO_ME_ID && r.status === 'going')
    for (const s of stops.filter((x) => x.crawl_id === crawls[0].id)) {
      assert.ok(mine.some((r) => r.flyer_id === s.flyer_id))
    }
  })

  test('listMyGoingNights has exactly the 3 past seed nights', async () => {
    const nights = await createLocalBackend(new Date('2026-12-11T21:07:00-05:00')).listMyGoingNights()
    assert.deepEqual([...new Set(nights)].sort(), ['2026-12-08', '2026-12-09', '2026-12-10'])
  })

  test('a save from an earlier night drops seed-flyer RSVPs but keeps the streak at 3', async () => {
    shimStorage()
    const friday = new Date('2026-12-11T21:07:00-05:00')
    const first = createLocalBackend(friday)
    const seedFlyer = (await first.listActiveFlyers(friday))[0].id
    await first.setRsvp(seedFlyer, 'going')
    const own = await first.createFlyer({ ...input, starts_at: '2026-12-12T21:00:00-05:00', ends_at: '2026-12-12T23:00:00-05:00' })
    await first.setRsvp(own.id, 'going')

    const saturday = createLocalBackend(new Date('2026-12-12T21:07:00-05:00'))
    const mine = (await saturday.listRsvps()).filter((r) => r.user_id === DEMO_ME_ID && r.status === 'going')
    assert.ok(!mine.some((r) => r.flyer_id === seedFlyer))
    assert.ok(mine.some((r) => r.flyer_id === own.id))
    const pastNights = (await saturday.listMyGoingNights()).filter((n) => n < '2026-12-12')
    assert.deepEqual([...new Set(pastNights)].sort(), ['2026-12-09', '2026-12-10', '2026-12-11'])
  })

  test('simulated activity: friend goes to a nearby flyer, unsubscribe clears timer', async () => {
    mock.timers.enable({ apis: ['setTimeout'] })
    const b = createLocalBackend(NOW)
    const before = await b.listRsvps()
    const events: unknown[] = []
    const off = b.subscribe((e) => events.push(e))
    mock.timers.tick(20_000)
    assert.deepEqual(events, [{ kind: 'rsvps' }])
    const after = await b.listRsvps()
    const added = after.filter((r) => !before.some((o) => o.user_id === r.user_id && o.flyer_id === r.flyer_id && o.status === r.status))
    assert.equal(added.length, 1)
    const friends = await b.listFriendIds()
    assert.ok(friends.includes(added[0].user_id))
    const flyer = (await b.listActiveFlyers(new Date())).find((f) => f.id === added[0].flyer_id)!
    assert.ok(distanceMeters(FALLBACK_LOCATION, { lng: flyer.lng, lat: flyer.lat }) <= WALK_RADIUS_M)
    off()
    mock.timers.tick(60_000)
    assert.equal(events.length, 1)
  })

  test('seed sanity', () => {
    assert.ok(SEED_USER_IDS.length > 1 && buildSeedData(NOW).flyers.length > 0)
  })
})

describe('pickBackendMode', () => {
  test('requires url and key', () => {
    assert.equal(pickBackendMode({}), 'local')
    assert.equal(pickBackendMode({ url: 'x' }), 'local')
    assert.equal(pickBackendMode({ url: 'x', key: 'y' }), 'supabase')
  })
})
