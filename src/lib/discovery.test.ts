import assert from 'node:assert/strict'
import test from 'node:test'
import { buildDemoData } from '../data/demoCatalog.ts'
import { buildSeedData } from '../data/seed.ts'
import { EMPTY_DISCOVERY, narrowFlyers, neighborhoodsFor } from './discovery.ts'

const { flyers } = buildSeedData(new Date('2026-12-12T21:00:00-05:00'))
const [roof, comedy, dumplings] = flyers
const outside = { ...roof, lat: 40.81, address: null, title: 'Uptown Jam' }
const events = [outside, dumplings, comedy, roof]

test('blank searches preserve input order including unknown areas', () => {
  assert.deepEqual(narrowFlyers(events, { ...EMPTY_DISCOVERY, text: '   ' }), events)
  assert.deepEqual(narrowFlyers(events, { ...EMPTY_DISCOVERY, text: '  MusIC ' }), [outside, roof])
})

test('searches title and address case-insensitively even with missing addresses', () => {
  assert.deepEqual(narrowFlyers(events, { ...EMPTY_DISCOVERY, text: 'UPTOWN' }), [outside])
  assert.deepEqual(narrowFlyers(events, { ...EMPTY_DISCOVERY, text: 'orchARD' }), [roof])
  assert.deepEqual(narrowFlyers(events, { ...EMPTY_DISCOVERY, text: 'missing' }), [])
})

test('vibes widen each other while neighborhood and search narrow the results', () => {
  const query = { ...EMPTY_DISCOVERY, neighborhood: 'Lower East Side', vibes: new Set([roof.vibe, comedy.vibe]) }
  assert.deepEqual(narrowFlyers(events, query), [comedy, roof])
  assert.deepEqual(narrowFlyers(events, { ...query, text: 'vinyl' }), [roof])
  assert.deepEqual(narrowFlyers(events, { ...query, text: 'dumpling' }), [])
  assert.deepEqual(narrowFlyers(events, EMPTY_DISCOVERY), [outside, dumplings, comedy, roof])
})

test('available areas are sorted and unique, omitting unknown points', () => {
  assert.deepEqual(neighborhoodsFor([...events, flyers[6]]), ['East Village', 'Lower East Side'])
})

test('sponsored search finds eight local rewards and combines with text, vibe and area', () => {
  const demo = buildDemoData(new Date('2026-12-12T21:00:00-05:00')).flyers
  const sponsored = { ...EMPTY_DISCOVERY, sponsoredOnly: true }
  assert.equal(narrowFlyers(demo, sponsored).length, 8)
  assert.deepEqual(narrowFlyers(flyers, sponsored), [])
  const query = { ...sponsored, text: 'rent day', vibes: new Set([dumplings.vibe]), neighborhood: 'Lower East Side' }
  assert.deepEqual(narrowFlyers(demo, query).map(f => f.title), ['Copperstoop Rent Day Supper'])
  assert.deepEqual(narrowFlyers(demo, { ...query, text: 'arcade' }), [])
  assert.deepEqual(narrowFlyers(demo, { ...query, vibes: new Set([roof.vibe]) }), [])
  assert.deepEqual(narrowFlyers(demo, { ...query, neighborhood: 'Midtown' }), [])
  assert.deepEqual(narrowFlyers(demo, EMPTY_DISCOVERY), demo)
})
