import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALEX_ID, BAR_ID, SET_ID, TONY_ID } from '../data/demoNight.ts'
import { createLocalBackend } from './backend/local.ts'
import { nowFor, rehearsalStart } from './demoClock.ts'

test('7pm follows the New York night even across daylight saving transitions', () => {
  for (const [real, start] of [
    ['2026-03-08T04:59:00-04:00', '2026-03-07T19:00:00-05:00'],
    ['2026-03-08T05:00:00-04:00', '2026-03-08T19:00:00-04:00'],
    ['2026-11-01T04:59:00-05:00', '2026-10-31T19:00:00-04:00'],
    ['2026-11-01T05:00:00-05:00', '2026-11-01T19:00:00-05:00'],
  ]) {
    assert.equal(rehearsalStart(new Date(real)).getTime(), Date.parse(start))
  }
})

test('both personas stay before dinner past 5am while ordinary local time advances', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-13T04:58:00-05:00') })
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  } })
  t.after(() => { Reflect.deleteProperty(globalThis, 'localStorage') })
  const regular = createLocalBackend()
  const start = rehearsalStart(new Date())
  const tony = createLocalBackend(start, 'tony')
  const dj = createLocalBackend(start, 'dj')
  t.mock.timers.tick(5 * 60_000)
  assert.equal(nowFor(regular).getTime(), Date.now())
  for (const backend of [tony, dj]) {
    assert.equal(nowFor(backend).getTime(), Date.parse('2026-12-12T19:00:00-05:00'))
    const flyers = await backend.listActiveFlyers(nowFor(backend))
    assert.ok(flyers.some(f => f.id === SET_ID))
    assert.ok((await backend.listRsvps()).some(r => r.flyer_id === SET_ID && r.user_id === ALEX_ID))
  }
  assert.ok(await tony.createInvite(SET_ID))
  await tony.setRsvp(BAR_ID, 'going')
  const mine = (await tony.listRsvps()).find(r => r.flyer_id === BAR_ID && r.user_id === TONY_ID)
  assert.equal(mine?.created_at, start.toISOString())
  tony.crew!.invite([ALEX_ID])
  assert.deepEqual(tony.crew!.list().map(row => row.userId), [ALEX_ID])
})

test('an explicit persona fixture time is preserved', () => {
  const at = new Date('2026-12-12T20:30:00-05:00')
  assert.equal(nowFor(createLocalBackend(at, 'dj')).getTime(), at.getTime())
})
