import assert from 'node:assert/strict'
import test from 'node:test'
import { computeHabitProgress } from './habitProgress.ts'

// Saturday Dec 12, 2026, 10pm ET.
const now = new Date('2026-12-13T03:00:00Z')

test('cold start asks for a first night', () => {
  assert.deepEqual(computeHabitProgress([], 0, false, now), {
    dailyRewardUnlocked: false, weeklyOutings: 0, nextMilestoneLabel: "Add a night out to start today's reward",
  })
})

test('a stitched plan alone does not unlock the daily reward', () => {
  const p = computeHabitProgress([], 1, false, now)
  assert.equal(p.dailyRewardUnlocked, false)
  assert.equal(p.nextMilestoneLabel, "Show up tonight to unlock today's reward")
})

test('verified today unlocks the reward and counts toward the week', () => {
  const p = computeHabitProgress(['2026-12-13T01:00:00Z', '2026-12-11T01:00:00Z'], 0, true, now)
  assert.equal(p.dailyRewardUnlocked, true)
  assert.equal(p.weeklyOutings, 2)
  assert.equal(p.nextMilestoneLabel, '1 more night this week for Neighborhood Regular')
})

test('the week rolls over on Monday in NYC time, and 1am Monday still belongs to Sunday night', () => {
  // Sunday Dec 13 at 9pm ET and Monday Dec 14 at 1am ET (Sunday night).
  const sundayNight = '2026-12-14T02:00:00Z'
  const mondayEarly = new Date('2026-12-14T06:00:00Z')
  assert.equal(computeHabitProgress([sundayNight, '2026-12-13T01:00:00Z'], 0, false, mondayEarly).weeklyOutings, 2)
  // Monday 9pm ET starts a new week.
  assert.equal(computeHabitProgress([sundayNight], 0, false, new Date('2026-12-15T02:00:00Z')).weeklyOutings, 0)
})

test('ignores future and malformed visits', () => {
  assert.equal(computeHabitProgress(['2026-12-13T04:00:00Z', 'bad'], 0, false, now).weeklyOutings, 0)
})
