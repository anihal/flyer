import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeEvent } from './normalize.ts'
import type { RawEvent } from './sources/types.ts'

const now = new Date('2026-12-11T22:00:00Z')
const raw: RawEvent = {
  sourceName: 'test',
  externalId: '1',
  title: 'Night Gathering',
  description: 'Come by',
  startsAt: '2026-12-11T23:00:00Z',
  endsAt: '2026-12-12T03:00:00Z',
  lat: 40.74,
  lng: -73.98,
  address: 'Madison Square Park',
  url: 'https://example.org/events/1',
  imageUrl: null,
  categoryHint: null,
}

test('maps a cross-midnight event to an unboosted web flyer', () => {
  assert.deepEqual(normalizeEvent(raw, now), {
    title: raw.title,
    description: raw.description,
    vibe: 'popup',
    starts_at: '2026-12-11T23:00:00.000Z',
    ends_at: '2026-12-12T03:00:00.000Z',
    lat: raw.lat,
    lng: raw.lng,
    address: raw.address,
    image_url: raw.imageUrl,
    source: 'web',
    source_url: raw.url,
    boosted: false,
  })
})

test('defaults to three hours from the start when the end is absent', () => {
  assert.equal(normalizeEvent({ ...raw, endsAt: null }, now)?.ends_at, '2026-12-12T02:00:00.000Z')
})

test('accepts a twelve-hour event starting exactly twelve hours from now', () => {
  const event = { ...raw, startsAt: '2026-12-12T10:00:00Z', endsAt: '2026-12-12T22:00:00Z' }
  assert.ok(normalizeEvent(event, now))
})

const invalid: Record<string, Partial<RawEvent>> = {
  ended: { startsAt: '2026-12-11T20:00:00Z', endsAt: '2026-12-11T21:00:00Z' },
  'ending now': { startsAt: '2026-12-11T20:00:00Z', endsAt: now.toISOString() },
  'too late': { startsAt: '2026-12-12T10:00:01Z', endsAt: null },
  'too long': { endsAt: '2026-12-12T11:00:01Z' },
  'zero duration': { endsAt: raw.startsAt },
  'missing latitude': { lat: null },
  'outside NYC': { lat: 41.5 },
  'invalid longitude': { lng: NaN },
  'invalid start': { startsAt: 'garbage' },
  'invalid end': { endsAt: 'garbage' },
  'blank title': { title: '   ' },
  'unsafe URL': { url: 'javascript:alert(1)' },
}

for (const [reason, overrides] of Object.entries(invalid)) {
  test(`rejects event with ${reason}`, () => {
    assert.equal(normalizeEvent({ ...raw, ...overrides }, now), null)
  })
}

test('classifies category hints and falls back to title keywords', () => {
  assert.equal(normalizeEvent({ ...raw, categoryHint: 'Farmers Market' }, now)?.vibe, 'food')
  assert.equal(normalizeEvent({ ...raw, categoryHint: 'Sidewalk Sale' }, now)?.vibe, 'shopping')
  assert.equal(normalizeEvent({ ...raw, title: 'Spring Parade' }, now)?.vibe, 'outdoors')
})

test('trims titles, converts uppercase to title case and limits length', () => {
  assert.equal(normalizeEvent({ ...raw, title: ' STREET FAIR  ' }, now)?.title, 'Street Fair')
  assert.equal(normalizeEvent({ ...raw, title: 'Long'.repeat(25) }, now)?.title, 'Long'.repeat(20))
})
