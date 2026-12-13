import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'
import { BAR_ID, DJ_ID, SET_ID, TONY_ID } from '../../data/demoNight.ts'
import { DEMO_ME_ID } from '../../data/seed.ts'
import { nightPlanKey } from '../nightPlan.ts'
import { savedKey } from '../saved.ts'
import { createLocalBackend } from './local.ts'

const now = new Date('2026-12-12T18:30:00-05:00')

function storage() {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
    removeItem: (key: string) => items.delete(key),
  }
}

beforeEach(() => {
  mock.timers.enable({ apis: ['Date'], now: now.getTime() })
  const tab = Object.assign(new EventTarget(), {
    location: { href: 'https://example.test/' },
    history: { replaceState(_state: unknown, _title: string, url: URL) { tab.location.href = url.href } },
  })
  for (const [key, value] of Object.entries({ localStorage: storage(), sessionStorage: storage(), window: tab })) {
    Object.defineProperty(globalThis, key, { configurable: true, value })
  }
})

afterEach(() => {
  mock.timers.reset()
  for (const key of ['localStorage', 'sessionStorage', 'window']) Reflect.deleteProperty(globalThis, key)
})

test('public changes reach the other tab and survive independent writes and reloads', async () => {
  const tony = createLocalBackend(now, 'tony')
  const dj = createLocalBackend(now, 'dj')
  const events: string[] = []
  const off = dj.subscribe(e => events.push(e.kind))
  const sync = () => window.dispatchEvent(Object.assign(new Event('storage'), { key: `flyer:demo:v1:${TONY_ID}` }))
  const set = (await dj.listActiveFlyers(now)).find(f => f.id === SET_ID)!
  assert.equal(set.created_by, DJ_ID)
  assert.deepEqual((await tony.listActiveFlyers(now)).filter(f => f.created_by === DJ_ID).map(f => f.id), [SET_ID])
  const visits = await dj.listMyGoingVisits()
  await tony.setRsvp(SET_ID, 'going')
  await tony.setRsvp(SET_ID, 'going')
  const post = await tony.createFlyer({ ...set, title: 'Rehearsal' })
  sync()
  assert.ok(events.includes('rsvps') && events.includes('flyers'))
  assert.equal((await dj.listRsvps()).filter(r => r.user_id === TONY_ID && r.flyer_id === SET_ID).length, 1)
  assert.deepEqual(await dj.listMyGoingVisits(), visits)
  assert.equal((await dj.listActiveFlyers(now)).find(f => f.id === post.id)?.created_by, TONY_ID)
  await dj.setRsvp(post.id, 'going')
  const encore = await dj.createFlyer({ ...set, title: 'Encore' })
  const again = createLocalBackend(now, 'tony')
  assert.equal((await again.listActiveFlyers(now)).find(f => f.id === encore.id)?.created_by, DJ_ID)
  assert.ok((await again.listRsvps()).some(r => r.user_id === DJ_ID && r.flyer_id === post.id))
  assert.ok((await again.listRsvps()).some(r => r.user_id === TONY_ID && r.flyer_id === SET_ID))
  await again.setRsvp(SET_ID, null)
  sync()
  assert.ok(!(await dj.listRsvps()).some(r => r.user_id === TONY_ID && r.flyer_id === SET_ID))
  off()
  const count = events.length
  sync()
  assert.equal(events.length, count)
})

test('tab selection survives a clean URL and reset clears only the rehearsal', async () => {
  // A fresh module represents each page load with its own cached backend.
  let load = 0
  async function open(search: string) {
    window.location.href = 'https://example.test/' + search
    const { getBackend } = await import(`./index.ts?load=${load++}`) as typeof import('./index.ts')
    return getBackend()
  }
  const regular = await open('')
  await regular.setDisplayName('Local')
  const tony = await open('?demo=tony')
  assert.equal((await tony.me()).id, TONY_ID)
  await tony.setRsvp(BAR_ID, 'going')
  await tony.simulateGuest!(BAR_ID, 'add')
  assert.equal((await (await open('')).listMyReferrals())?.length, 1)
  const dj = await open('?demo=dj')
  assert.equal((await dj.me()).id, DJ_ID)
  assert.deepEqual(await dj.listMyReferrals(), [])
  assert.equal((await (await open('')).me()).id, DJ_ID)
  const privateKeys = (id: string) => [savedKey('local', id), nightPlanKey('local', id), `flyer.demoPaid:${id}`]
  for (const id of [TONY_ID, DJ_ID, DEMO_ME_ID]) {
    for (const key of privateKeys(id)) localStorage.setItem(key, 'saved')
  }
  const fresh = await open('?demo=reset')
  assert.equal((await fresh.me()).id, TONY_ID)
  assert.equal(new URL(window.location.href).searchParams.get('demo'), 'tony')
  assert.deepEqual(await fresh.listMyReferrals(), [])
  assert.ok(!(await fresh.listRsvps()).some(r => r.user_id === TONY_ID && r.flyer_id === BAR_ID))
  for (const key of [...privateKeys(TONY_ID), ...privateKeys(DJ_ID)]) assert.equal(localStorage.getItem(key), null)
  for (const key of privateKeys(DEMO_ME_ID)) assert.equal(localStorage.getItem(key), 'saved')
  assert.equal((await (await open('?demo=off')).me()).name, 'Local')
  assert.equal((await (await open('')).me()).id, DEMO_ME_ID)
})
