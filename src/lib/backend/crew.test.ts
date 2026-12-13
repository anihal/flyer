import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ALEX_ID, BAR_ID, PAULIE_ID, TONY_ID } from '../../data/demoNight.ts'
import { createLocalBackend, resetDemoNight } from './local.ts'
import { eventPoints } from '../referralRewards.ts'

test('two invitations yield one public RSVP and one private reward after acceptance', async t => {
  const now = new Date('2026-12-12T19:00:00-05:00')
  t.mock.timers.enable({ apis: ['Date'], now: now.getTime() })
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  } })
  t.after(() => { Reflect.deleteProperty(globalThis, 'localStorage') })
  const tony = createLocalBackend(now, 'tony')
  const dj = createLocalBackend(now, 'dj')
  const crew = tony.crew!
  assert.equal(dj.crew, undefined)
  assert.throws(() => crew.invite([ALEX_ID]))
  await tony.setRsvp(BAR_ID, 'going')
  crew.invite([ALEX_ID, ALEX_ID, PAULIE_ID, TONY_ID])
  assert.equal(crew.list().length, 2)
  assert.deepEqual(await tony.listMyReferrals(), [])
  crew.answer(ALEX_ID, true)
  crew.answer(ALEX_ID, true)
  const restored = createLocalBackend(now, 'tony')
  assert.deepEqual(restored.crew!.list().map(r => r.status), ['accepted', 'pending'])
  const rewards = (await restored.listMyReferrals())!
  assert.equal(rewards.length, 1)
  assert.equal(eventPoints(rewards[0]).host, 25)
  assert.deepEqual(await dj.listMyReferrals(), [])
  const alex = async () => (await dj.listRsvps()).filter(r => r.flyer_id === BAR_ID && r.user_id === ALEX_ID)
  assert.equal((await alex()).length, 1)
  crew.answer(ALEX_ID, false)
  crew.answer(ALEX_ID, true)
  assert.equal((await alex()).length, 0)
  assert.deepEqual(await restored.listMyReferrals(), [])
  resetDemoNight()
  assert.deepEqual(crew.list(), [])
})
