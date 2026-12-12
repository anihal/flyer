import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  createNycPermitsSource, geocode, geocodeQuery, nyLocalToUtcIso, parsePermitRows, utcToNyLocal,
} from './nycPermits.ts'

const permits = JSON.parse(readFileSync(new URL('../__fixtures__/nyc-permits.json', import.meta.url), 'utf8'))
const park = JSON.parse(readFileSync(new URL('../__fixtures__/geosearch-dante-park.json', import.meta.url), 'utf8'))
const now = new Date('2026-12-12T05:30:00Z')
const row = {
  event_id: '123', event_name: 'Winter market', event_type: 'Special Event',
  event_location: 'Dante Park: Dante Park', event_borough: 'Manhattan',
  start_date_time: '2026-12-12T00:00:00.000', end_date_time: '2026-12-12T03:00:00.000',
}

test('NYC wall times round trip across winter, summer and the spring transition', () => {
  for (const [local, utc] of [
    ['2026-12-11T17:00:00.000', '2026-12-11T22:00:00.000Z'],
    ['2026-07-11T17:00:00.000', '2026-07-11T21:00:00.000Z'],
    ['2026-03-08T03:30:00.000', '2026-03-08T07:30:00.000Z'],
  ]) {
    assert.equal(nyLocalToUtcIso(local), utc)
    assert.equal(utcToNyLocal(new Date(utc)), local)
  }
  assert.equal(utcToNyLocal(now), '2026-12-12T00:30:00.000')
})

test('skips nonexistent spring times and chooses the earlier fall occurrence', () => {
  assert.throws(() => nyLocalToUtcIso('2026-03-08T02:30:00.000'), RangeError)
  assert.equal(nyLocalToUtcIso('2026-11-01T01:30:00.000'), '2026-11-01T05:30:00.000Z')
})

test('queries drop park sublocations and street ranges', () => {
  assert.equal(geocodeQuery(row.event_location, 'Manhattan'), 'Dante Park, Manhattan')
  assert.equal(geocodeQuery('Broadway between 1 and 2', 'Queens'), 'Broadway, Queens')
  assert.equal(geocodeQuery('  ', 'Queens'), null)
})

test('permit rows have stable IDs and skip closures and invalid timestamps', () => {
  const events = parsePermitRows(permits)
  assert.ok(events.length > 0)
  for (const event of events) {
    assert.match(event.url, /event_id=\d+$/)
    assert.doesNotMatch(event.title, /closure/i)
  }
  assert.deepEqual(parsePermitRows([null, { ...row, start_date_time: undefined },
    { ...row, start_date_time: 'invalid' }, { ...row, event_name: 'Park closed' }]), [])
})

test('requests the local 12-hour window and checks borough before assigning coordinates', async () => {
  const source = createNycPermitsSource(async input => {
    const url = new URL(String(input))
    if (url.hostname === 'data.cityofnewyork.us') {
      assert.equal(url.searchParams.get('$limit'), '30')
      assert.match(url.searchParams.get('$where')!, /start_date_time < '2026-12-12T12:30:00.000'/)
      assert.match(url.searchParams.get('$where')!, /end_date_time > '2026-12-12T00:30:00.000'/)
      return Response.json([row, { ...row, event_id: '124', event_borough: 'Queens' }, ...permits])
    }
    return Response.json(park)
  })
  const events = await source.fetchEvents(now, 10)
  assert.ok(events.length <= 10)
  assert.equal(events[0].lng, -73.98254)
  assert.equal(events[1].lat, null)
})

test('only accepts the first GeoSearch result inside NYC', async () => {
  const outside = { geometry: { coordinates: [-73.98, 41.5] } }
  const response = { features: [outside, ...park.features] }
  assert.equal(await geocode('Park', null, async () => Response.json(response)), null)
})

test('caps results and caches both hits and misses across at most 40 lookups', async () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({
    ...row, event_id: String(i), event_location: 'Park ' + Math.floor(i / 2),
  }))
  const queries: string[] = []
  const source = createNycPermitsSource(async input => {
    const query = new URL(String(input)).searchParams.get('text')
    if (!query) return Response.json(rows)
    queries.push(query)
    return Response.json(queries.length % 2 ? park : { features: [] })
  })
  const events = await source.fetchEvents(now, 90)
  assert.ok(events.length <= 90)
  assert.equal(queries.length, 40)
  assert.equal(new Set(queries).size, 40)
})

test('Socrata HTTP failures identify the source', async () => {
  const source = createNycPermitsSource(async () => new Response(null, { status: 500 }))
  await assert.rejects(source.fetchEvents(now, 10), /nyc-permits/)
})

test('excludes starts older than twelve hours before Socrata limits the batch', async () => {
  const source = createNycPermitsSource(async input => {
    const query = new URL(String(input)).searchParams
    assert.match(query.get('$where')!, /start_date_time >= '2026-12-11T12:30:00.000'/)
    return Response.json([])
  })
  await source.fetchEvents(now, 10)
})
