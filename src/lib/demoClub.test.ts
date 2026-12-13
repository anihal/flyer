import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { BAR_ID, buildDemoNight, DJ_ID, SET_ID, TONY_ID } from '../data/demoNight.ts'
import { CLUB_KEY, offersClub, setClubOffer } from './demoClub.ts'

const now = new Date('2026-12-12T19:00:00-05:00')
const { flyers } = buildDemoNight(now)
const set = flyers.find(f => f.id === SET_ID)!
const bar = flyers.find(f => f.id === BAR_ID)!
const next = flyers.find(f => f.title === 'Blue Hour')!

beforeEach(() => {
  const data = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  } })
})

afterEach(() => { Reflect.deleteProperty(globalThis, 'localStorage') })

test('only Afterglow defaults to an offer, and only until it ends', () => {
  assert.deepEqual(flyers.filter(f => offersClub(f, now)), [set])
  assert.equal(offersClub(set, new Date(set.ends_at)), false)
  assert.throws(() => setClubOffer(set, TONY_ID, false))
  assert.throws(() => setClubOffer(bar, DJ_ID, true))
  assert.equal(offersClub({ ...set, created_by: TONY_ID }, now), false)
})

test('offer changes follow each occurrence and reflect another tab on the next read', () => {
  setClubOffer(set, DJ_ID, false)
  setClubOffer(next, DJ_ID, true)
  assert.equal(offersClub(set, now), false)
  assert.equal(offersClub(next, now), true)
  assert.equal(offersClub({ ...next, starts_at: set.starts_at }, now), false)
  localStorage.setItem(CLUB_KEY, '[]')
  assert.equal(offersClub(set, now), true)
  assert.equal(offersClub(next, now), false)
})

test('invalid settings fall back to defaults and storage failures reach the owner', () => {
  for (const raw of ['{', 'x'.repeat(65537), JSON.stringify([null, { id: next.id, startsAt: next.starts_at, enabled: 'yes' }])]) {
    localStorage.setItem(CLUB_KEY, raw)
    assert.equal(offersClub(next, now), false)
    assert.equal(offersClub(set, now), true)
  }
  localStorage.setItem = () => { throw new Error('quota exceeded') }
  assert.throws(() => setClubOffer(next, DJ_ID, true), /quota exceeded/)
})
