import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activeSaved, parseSaved, savedKey, toggleBookmark } from './saved.ts'
import { buildDemoData } from '../data/demoCatalog.ts'

const now = new Date('2026-12-12T04:45:00-05:00')
const seed = { ...buildDemoData(now).flyers[0], ends_at: '2026-12-12T09:00:00-05:00' }
const post = { ...seed, id: 'own' }

test('storage is scoped by backend and user', () => {
  assert.notEqual(savedKey('local', 'a'), savedKey('local', 'b'))
  assert.notEqual(savedKey('local', 'a'), savedKey('supabase', 'a'))
})

test('save, reload and unsave only persist the event identity', () => {
  const records = toggleBookmark([], post, now)
  assert.deepEqual(Object.keys(records[0]).sort(), ['id', 'occurrence'])
  const loaded = parseSaved(JSON.stringify(records))
  assert.deepEqual(activeSaved(loaded, [post, seed], now), [post])
  assert.deepEqual(toggleBookmark(loaded, post, now), [])
})

test('malformed and absent storage are harmless', () => {
  for (const raw of [null, 'bad', '{}', '[null,{},{"id":1,"occurrence":1}]']) assert.deepEqual(parseSaved(raw), [])
})

test('seed saves follow the NYC night of saving despite shifting starts, posts keep their exact occurrence', () => {
  const records = toggleBookmark(toggleBookmark([], seed, now), post, now)
  const shifted = { ...seed, starts_at: '2026-12-12T06:00:00-05:00' }
  assert.deepEqual(activeSaved(records, [shifted, { ...post, starts_at: shifted.starts_at }], now), [shifted])
  assert.deepEqual(activeSaved(records, [shifted, post], new Date('2026-12-12T05:00:00-05:00')), [post])
  assert.deepEqual(activeSaved(records, [post], new Date(post.ends_at)), [])
})
