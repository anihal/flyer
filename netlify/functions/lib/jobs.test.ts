import assert from 'node:assert/strict'
import test from 'node:test'
import { expiryCutoffs, runIngest } from './jobs.ts'
import type { EventSource, RawEvent } from './sources/types.ts'

const now = new Date('2026-12-12T12:00:00Z')
const event: RawEvent = {
  sourceName: 'Market',
  externalId: '1',
  title: 'Winter Market',
  description: null,
  startsAt: now.toISOString(),
  endsAt: null,
  lat: 40.74,
  lng: -73.98,
  address: null,
  url: 'https://example.org/1',
  imageUrl: null,
  categoryHint: null,
}
const broken: EventSource = {
  name: 'Calendar',
  fetchEvents() {
    throw new Error('Private upstream details')
  },
}

test('continues after a source throws and reports only its name', async () => {
  const market: EventSource = {
    name: 'Market',
    async fetchEvents(date, limit) {
      assert.equal(date, now)
      assert.equal(limit, 60)
      return [event, { ...event, url: 'https://example.org/2' }]
    },
  }
  const result = await runIngest({
    now,
    sources: [broken, market],
    upsert: async rows => rows.length,
  })
  assert.deepEqual(result, { fetched: 2, kept: 2, upserted: 2, errors: ['Calendar failed'] })
})

test('keeps the first valid row per URL in source order and reports the write count', async () => {
  const result = await runIngest({
    now,
    limit: 1,
    sources: [
      { name: 'Market', fetchEvents: async (_, limit) => {
        assert.equal(limit, 1)
        return [event]
      } },
      { name: 'Other', fetchEvents: async () => [{ ...event, title: 'Duplicate' }] },
    ],
    async upsert(rows) {
      assert.deepEqual(rows.map(row => row.title), [event.title])
      return 0
    },
  })
  assert.deepEqual(result, { fetched: 2, kept: 1, upserted: 0, errors: [] })
})

test('skips writes when every source fails or has no usable events', async () => {
  const invalid = { name: 'Market', fetchEvents: async () => [{ ...event, lat: null }] }
  for (const sources of [[broken], [invalid], [broken, invalid]]) {
    const result = await runIngest({ now, sources, upsert: async () => assert.fail('unexpected write') })
    assert.equal(result.kept, 0)
    assert.equal(result.upserted, 0)
  }
})

test('preserves seven days of web and user flyers for RSVP streaks', () => {
  assert.deepEqual(expiryCutoffs(now), {
    web: '2026-12-05T12:00:00.000Z',
    user: '2026-12-05T12:00:00.000Z',
  })
})
