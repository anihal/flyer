import assert from 'node:assert/strict'
import { test } from 'node:test'
import { windowFromPresets } from './postWindow.ts'

test('every preset combination starts on time and has a positive duration', () => {
  const now = new Date('2026-12-11T20:15:00-05:00')
  const starts = { now: 0, '30m': 30, '1h': 60, '9pm': 45 }
  for (const start of ['now', '30m', '1h', '9pm'] as const) {
    for (const duration of [1, 2, 3, 'late'] as const) {
      const { starts_at, ends_at } = windowFromPresets(start, duration, now)
      assert.equal(Date.parse(starts_at), now.getTime() + starts[start] * 60_000)
      const elapsed = Date.parse(ends_at) - Date.parse(starts_at)
      assert.ok(elapsed > 0)
      if (duration !== 'late') assert.equal(elapsed, duration * 3_600_000)
    }
  }
})

test('9pm after 10pm rolls to the next NYC day, even across New Year', () => {
  const now = new Date('2026-12-31T22:00:00-05:00')
  const { starts_at, ends_at } = windowFromPresets('9pm', 'late', now)
  assert.equal(Date.parse(starts_at), Date.parse('2027-01-01T21:00:00-05:00'))
  assert.equal(Date.parse(ends_at), Date.parse('2027-01-02T04:00:00-05:00'))
})

test('late at 1am ends at 4am the same morning across both DST changes', () => {
  for (const [start, end] of [
    ['2026-03-08T01:00:00-05:00', '2026-03-08T04:00:00-04:00'],
    ['2026-11-01T01:00:00-04:00', '2026-11-01T04:00:00-05:00'],
  ]) {
    const { ends_at } = windowFromPresets('now', 'late', new Date(start))
    assert.equal(Date.parse(ends_at), Date.parse(end))
  }
})

test('late uses the following morning if the selected start is exactly 4am', () => {
  const now = new Date('2026-07-04T03:30:00-04:00')
  const { ends_at } = windowFromPresets('30m', 'late', now)
  assert.equal(Date.parse(ends_at), Date.parse('2026-07-05T04:00:00-04:00'))
})
