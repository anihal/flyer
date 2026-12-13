import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { ALEX_ID, BAR_ID, DJ_ID, PAULIE_ID, TONY_ID } from '../data/demoNight.ts'
import { answerCrew, CREW_KEY, inviteCrew, loadCrew, saveCrew, type CrewInvite } from './demoCrew.ts'
import { referralRewards } from './referralRewards.ts'

const startsAt = '2026-12-13T05:15:00.000Z'
const eligible = [ALEX_ID, PAULIE_ID]
const pending = inviteCrew([], eligible, eligible)

beforeEach(() => {
  const data = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  } })
})

afterEach(() => { Reflect.deleteProperty(globalThis, 'localStorage') })

function credit(rows: CrewInvite[]) {
  return referralRewards(BAR_ID, rows.filter(r => r.status === 'accepted').length, false).hostPoints
}

test('only selected eligible guests can accept and sending grants zero credit', () => {
  const sent = inviteCrew([], [...eligible, TONY_ID], [ALEX_ID, ALEX_ID, DJ_ID, TONY_ID])
  assert.deepEqual(sent, [{ userId: ALEX_ID, status: 'pending' }])
  assert.deepEqual(answerCrew(sent, PAULIE_ID, true), sent)
  assert.equal(credit(sent), 0)
})

test('one acceptance survives reload and replay, cancellation permanently removes credit', () => {
  const accepted = answerCrew(pending, ALEX_ID, true)
  saveCrew(startsAt, accepted)
  assert.ok(CREW_KEY.includes(TONY_ID) && CREW_KEY.includes(BAR_ID))
  assert.deepEqual(loadCrew('2026-12-14T05:15:00.000Z'), [])
  const saved = loadCrew(startsAt)
  assert.deepEqual(saved, [{ userId: ALEX_ID, status: 'accepted' }, { userId: PAULIE_ID, status: 'pending' }])
  assert.equal(credit(answerCrew(saved, ALEX_ID, true)), 25)
  assert.equal(credit(pending), 0)
  saveCrew(startsAt, answerCrew(saved, ALEX_ID, false))
  const resent = inviteCrew(loadCrew(startsAt), eligible, eligible)
  assert.equal(credit(answerCrew(resent, ALEX_ID, true)), 0)
})

test('corrupt or oversized storage cannot grant duplicate credit and writes report failures', () => {
  for (const raw of ['{', 'x'.repeat(65537)]) {
    localStorage.setItem(CREW_KEY, raw)
    assert.deepEqual(loadCrew(startsAt), [])
  }
  const rows = [null, ...answerCrew(pending, ALEX_ID, true), ...pending, { userId: DJ_ID, status: 'unknown' }]
  localStorage.setItem(CREW_KEY, JSON.stringify({ startsAt, rows }))
  assert.deepEqual(loadCrew(startsAt), answerCrew(pending, ALEX_ID, true))
  localStorage.setItem = () => { throw new Error('quota exceeded') }
  assert.throws(() => saveCrew(startsAt, pending), /quota exceeded/)
})
