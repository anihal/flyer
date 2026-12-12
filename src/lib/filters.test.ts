import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyFilters } from './filters.ts'
import type { FilterId } from './filters.ts'
import type { LngLat } from './geo.ts'
import type { Flyer } from './types.ts'

const NOW = new Date('2026-12-11T20:00:00-05:00')
const ORIGIN: LngLat = { lng: -73.9857, lat: 40.7484 }
const M_PER_DEG = 111_320

function fl(id: string, start: string, end: string, meters: number, boosted = false): Flyer {
  return {
    id,
    title: id,
    description: null,
    vibe: 'party',
    lat: ORIGIN.lat + meters / M_PER_DEG,
    lng: ORIGIN.lng,
    address: null,
    starts_at: `2026-12-11T${start}:00-05:00`,
    ends_at: `2026-12-11T${end}:00-05:00`,
    image_url: null,
    source: 'user',
    source_url: null,
    created_by: null,
    boosted,
  }
}

const A = fl('A', '19:00', '23:00', 300) // now
const B = fl('B', '20:30', '22:00', 2000) // soon
const C = fl('C', '17:00', '19:00', 100) // ended
const D = fl('D', '22:30', '23:59', 500, true) // later, boosted
const E = fl('E', '19:30', '23:00', 1199) // now
const ALL = [A, B, C, D, E]

function ids(active: FilterId[]): string[] {
  return applyFilters(ALL, new Set(active), NOW, ORIGIN).map((f) => f.id)
}

test('no filters: boosted first, then by start, ended dropped', () => {
  assert.deepEqual(ids([]), ['D', 'A', 'E', 'B'])
})

test('now keeps flyers that already started', () => {
  assert.deepEqual(ids(['now']), ['A', 'E'])
})

test('now and soon combine with OR', () => {
  assert.deepEqual(ids(['now', 'soon']), ['A', 'E', 'B'])
})

test('walk excludes flyers beyond the radius', () => {
  const result = ids(['walk'])
  assert.ok(!result.includes('B'))
  assert.deepEqual(result, ['D', 'A', 'E'])
})

test('soon and walk combine with AND', () => {
  assert.deepEqual(ids(['soon', 'walk']), [])
})

test('input array is not mutated', () => {
  const input = [...ALL]
  applyFilters(input, new Set<FilterId>(), NOW, ORIGIN)
  assert.deepEqual(input, ALL)
})

function neighborIds(active: FilterId[], going: string[]): string[] {
  return applyFilters(ALL, new Set(active), NOW, ORIGIN, new Set(going)).map((f) => f.id)
}

test('neighbors keeps only flyers a friend is going to', () => {
  assert.deepEqual(neighborIds(['neighbors'], ['A', 'B']), ['A', 'B'])
})

test('neighbors and walk combine with AND', () => {
  assert.deepEqual(neighborIds(['neighbors', 'walk'], ['A', 'B']), ['A'])
})

test('neighbors with no friend going is empty', () => {
  assert.deepEqual(neighborIds(['neighbors'], []), [])
})

test('neighbors never brings back an ended flyer', () => {
  assert.deepEqual(neighborIds(['neighbors'], ['C']), [])
})

test('bilt keeps Drops (boosted) and crawl stops', () => {
  assert.deepEqual(applyFilters(ALL, new Set<FilterId>(['bilt']), NOW, ORIGIN, new Set(), new Set(['B'])).map((f) => f.id), ['D', 'B'])
})

test('paid keeps only events covered by a bought pass, and combines with AND', () => {
  const paid = (active: FilterId[]) => applyFilters(ALL, new Set(active), NOW, ORIGIN, new Set(), new Set(['B']), new Set(['A', 'B'])).map((f) => f.id)
  assert.deepEqual(paid(['paid']), ['A', 'B'])
  assert.deepEqual(paid(['paid', 'bilt']), ['B'])
  assert.deepEqual(paid(['paid', 'walk']), ['A'])
})
