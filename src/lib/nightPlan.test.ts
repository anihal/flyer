import assert from 'node:assert/strict'
import test from 'node:test'
import { activePlan, nightPlanKey, parseNightPlan, togglePlannedNight } from './nightPlan.ts'
import type { StitchedNight } from './nightStitcher.ts'

const night: StitchedNight = {
  flyerId: 'f1', leg: 'pre', partner: { name: 'Bar', neighborhood: null, offer: null, url: '' },
  partnerAt: '2026-12-13T00:45:00.000Z', partnerTimeLabel: '7:45pm', flyerTimeLabel: '9pm', suggestLyft: false,
  summaryText: '7:45pm drinks at Bar → 9pm Show',
}
const now = new Date('2026-12-13T00:00:00Z')
const endsAt = '2026-12-13T05:00:00.000Z'

test('toggles a night on and off and keeps plans separate per backend and user', () => {
  const on = togglePlannedNight([], night, endsAt, now)
  assert.equal(on.length, 1)
  assert.deepEqual(togglePlannedNight(on, night, endsAt, now), [])
  assert.notEqual(nightPlanKey('local', 'a'), nightPlanKey('supabase', 'a'))
})

test('prunes ended nights and sorts by partner time', () => {
  const later = { ...night, flyerId: 'f2', partnerAt: '2026-12-13T03:00:00.000Z', endsAt }
  const ended = { ...night, flyerId: 'f3', endsAt: '2026-12-12T23:00:00.000Z' }
  assert.deepEqual(activePlan([later, ended, { ...night, endsAt }], now).map((n) => n.flyerId), ['f1', 'f2'])
})

test('round-trips through storage and drops damaged rows', () => {
  const stored = JSON.stringify([...togglePlannedNight([], night, endsAt, now), { flyerId: 'x' }, 'junk'])
  assert.deepEqual(parseNightPlan(stored), [{ ...night, endsAt }])
  assert.deepEqual(parseNightPlan('{bad'), [])
  assert.deepEqual(parseNightPlan(null), [])
})
