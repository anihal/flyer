import assert from 'node:assert/strict'
import test from 'node:test'
import { BAR_ID, buildDemoNight, SET_ID } from '../data/demoNight.ts'
import { nearbyNight } from './nearbyNight.ts'

const now = new Date('2026-12-12T18:00:00-05:00')
const { flyers } = buildDemoNight(now)
const set = flyers.find(f => f.id === SET_ID)!
const bar = flyers.find(f => f.id === BAR_ID)!
const meal = flyers.find(f => f.title === 'Juniper Table')!

test('the demo set ranks both nearby dinners and the midnight bar first', () => {
  const { dinner, after } = nearbyNight(set, flyers, now)
  assert.deepEqual(dinner.slice(0, 2).map(s => s.flyer.title), ['Juniper Table', 'Northside Supper'])
  assert.deepEqual(after[0], { flyer: bar, minutes: 2 })
})

test('dinner must still be open and end in time to walk to the set', () => {
  const latest = { ...meal, id: 'latest', ends_at: '2026-12-12T20:58:00-05:00' }
  const candidates = [
    meal, latest,
    { ...meal, id: 'late', ends_at: '2026-12-12T20:59:00-05:00' },
    { ...meal, id: 'other', vibe: bar.vibe },
  ]
  const result = nearbyNight(set, candidates, new Date(meal.starts_at))
  assert.deepEqual(result.dinner.map(s => s.flyer), [latest, meal])
  assert.deepEqual(nearbyNight(set, candidates, new Date(latest.ends_at)).dinner, [])
})

test('after events allow the walk and start before 5am New York time', () => {
  const first = { ...bar, id: 'first', starts_at: '2026-12-13T00:02:00-05:00' }
  const last = { ...bar, id: 'last', starts_at: '2026-12-13T04:59:00-05:00', ends_at: '2026-12-13T06:00:00-05:00' }
  const candidates = [
    last, bar, first,
    { ...bar, id: 'early', starts_at: '2026-12-13T00:01:00-05:00' },
    { ...last, id: 'tomorrow', starts_at: '2026-12-13T05:00:00-05:00' },
  ]
  assert.deepEqual(nearbyNight(set, candidates, now).after.map(s => s.flyer), [first, bar, last])
})

test('use the 1200 meter radius before rounding walking minutes and ignore invalid rows', () => {
  const inside = { ...bar, lng: set.lng, lat: set.lat + 0.01079 }
  const outside = { ...inside, id: 'far', lat: set.lat + 0.0108 }
  const candidates = [inside, outside, { ...bar, starts_at: 'invalid' }, { ...bar, id: set.id }]
  assert.deepEqual(nearbyNight(set, candidates, now).after, [{ flyer: inside, minutes: 15 }])
  assert.deepEqual(nearbyNight(set, candidates, new Date(set.ends_at)), { dinner: [], after: [] })
})
