import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeStreak } from './streak.ts'

const TONIGHT = new Date('2026-12-11T22:00:00-05:00')

test('streak ending tonight counts 3', () => {
  assert.equal(computeStreak(['2026-12-11', '2026-12-10', '2026-12-09'], TONIGHT), 3)
})

test('streak ending last night counts 3', () => {
  assert.equal(computeStreak(['2026-12-10', '2026-12-09', '2026-12-08'], TONIGHT), 3)
})

test('stale streak is 0', () => {
  assert.equal(computeStreak(['2026-12-09'], TONIGHT), 0)
})

test('empty list is 0', () => {
  assert.equal(computeStreak([], TONIGHT), 0)
})

test('duplicate keys count once', () => {
  assert.equal(computeStreak(['2026-12-11', '2026-12-11'], TONIGHT), 1)
})

test('at 2am Saturday, Friday night still counts', () => {
  const d = new Date('2026-12-12T02:00:00-05:00')
  assert.equal(computeStreak(['2026-12-11', '2026-12-10'], d), 2)
})

test('streak crosses a month boundary', () => {
  const d = new Date('2026-12-01T21:00:00-05:00')
  assert.equal(computeStreak(['2026-12-01', '2026-11-30'], d), 2)
})
