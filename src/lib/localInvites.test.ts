import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { buildSeedData, DEMO_ME_ID } from '../data/seed.ts'
import { createLocalBackend } from './backend/local.ts'
import { localInvites } from './localInvites.ts'
import type { Flyer } from './types.ts'

const now = new Date('2026-12-12T20:00:00-05:00')
const event = buildSeedData(now).flyers[0]
const storage = new Map<string, string>()
function demo(events: Flyer[] = [event], at = now, user = DEMO_ME_ID) {
  return localInvites(user, events, () => at)
}
function enableStorage() {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
}
afterEach(() => {
  storage.clear()
  Reflect.deleteProperty(globalThis, 'localStorage')
})

test('stable per user and rehearsal night, with no automatic credit on share or self-open', async () => {
  enableStorage()
  const host = demo()
  const code = await host.createInvite(event.id)
  assert.ok(code)
  assert.equal(await host.acceptInvite(event.id, code), 'ineligible')
  assert.deepEqual(await host.listMyReferrals(), [])
  assert.equal(await host.simulateGuest(event.id, 'add'), 'accepted')
  const later = new Date(now.getTime() + 900000)
  const again = demo(buildSeedData(later).flyers, later)
  assert.equal(await again.createInvite(event.id), code)
  assert.equal((await again.listMyReferrals())[0].guests, 1)
  assert.deepEqual(await demo([event], now, 'other').listMyReferrals(), [])
  const tomorrow = new Date(now.getTime() + 86400000)
  const fresh = demo(buildSeedData(tomorrow).flyers, tomorrow)
  assert.deepEqual(await fresh.listMyReferrals(), [])
  assert.notEqual(await fresh.createInvite(event.id), code)
})

test('five simulated guests, undo, and expiry work without browser storage', async () => {
  const db = demo()
  assert.equal(await db.simulateGuest(event.id, 'undo'), 'ineligible')
  for (let i = 0; i < 5; i++) assert.equal(await db.simulateGuest(event.id, 'add'), 'accepted')
  assert.equal(await db.simulateGuest(event.id, 'add'), 'ineligible')
  assert.equal((await db.listMyReferrals())[0].guests, 5)
  assert.equal(await db.simulateGuest(event.id, 'undo'), 'accepted')
  assert.equal((await db.listMyReferrals())[0].guests, 4)
  const expired = demo([event], new Date(event.ends_at))
  assert.equal(await expired.createInvite(event.id), null)
  assert.equal(await expired.simulateGuest(event.id, 'add'), 'unavailable')
})

test('malformed or oversized local records do not grant points or prevent new invites', async () => {
  enableStorage()
  await demo().createInvite(event.id)
  const key = [...storage.keys()][0]
  for (const raw of ['bad', '{}', '[null]', ' '.repeat(70000), JSON.stringify([{ id: event.id, guests: 6 }])]) {
    storage.set(key, raw)
    const db = demo()
    assert.deepEqual(await db.listMyReferrals(), [])
    assert.ok(await db.createInvite(event.id))
  }
})

test('local adapter simulation never writes an RSVP', async () => {
  const db = createLocalBackend()
  const before = await db.listRsvps()
  const id = (await db.listActiveFlyers(new Date()))[0].id
  assert.equal(await db.simulateGuest?.(id, 'add'), 'accepted')
  assert.deepEqual(await db.listRsvps(), before)
})

test('the device keeps at most the latest 200 invitation records', async () => {
  enableStorage()
  const events = Array.from({ length: 201 }, () => ({ ...event, id: crypto.randomUUID() }))
  const db = demo(events)
  for (const flyer of events) await db.simulateGuest(flyer.id, 'add')
  const rows = await demo(events).listMyReferrals()
  assert.equal(rows.length, 200)
  assert.ok(!rows.some(r => r.flyerId === events[0].id))
  assert.ok(rows.some(r => r.flyerId === events[200].id))
})

test('a local code from another installation cannot award points or silently RSVP', async () => {
  const db = demo()
  assert.equal(await db.acceptInvite(event.id, crypto.randomUUID()), 'unavailable')
  assert.deepEqual(await db.listMyReferrals(), [])
})
