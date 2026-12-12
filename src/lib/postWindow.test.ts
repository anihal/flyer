import { test } from 'node:test'
import assert from 'node:assert/strict'
import { windowFromPresets } from './postWindow.ts'

const STARTS = ['now', '30m', '1h', '9pm'] as const
const DURATIONS = [1, 2, 3, 'late'] as const
const NOWS = ['2026-12-11T10:00:00-05:00', '2026-12-11T20:59:00-05:00', '2026-12-11T22:00:00-05:00', '2026-12-12T01:00:00-05:00', '2026-12-12T04:30:00-05:00', '2026-07-10T23:15:00-04:00']

test('every preset combination ends after it starts', () => {
  for (const n of NOWS) {
    for (const s of STARTS) {
      for (const d of DURATIONS) {
        const w = windowFromPresets(s, d, new Date(n))
        assert.ok(Date.parse(w.ends_at) > Date.parse(w.starts_at), `${n} ${s} ${d}`)
      }
    }
  }
})

test('now, 30m and 1h offset the start from now', () => {
  const now = new Date('2026-12-11T20:00:00-05:00')
  assert.equal(windowFromPresets('now', 2, now).starts_at, now.toISOString())
  assert.equal(windowFromPresets('30m', 2, now).starts_at, '2026-12-12T01:30:00.000Z')
  assert.equal(windowFromPresets('1h', 1, now).ends_at, '2026-12-12T03:00:00.000Z')
})

test('9pm before 9pm ET is tonight', () => {
  const w = windowFromPresets('9pm', 2, new Date('2026-12-11T18:00:00-05:00'))
  assert.equal(w.starts_at, new Date('2026-12-11T21:00:00-05:00').toISOString())
  assert.equal(w.ends_at, new Date('2026-12-11T23:00:00-05:00').toISOString())
})

test('9pm at 10pm ET is 9pm ET the next day', () => {
  const w = windowFromPresets('9pm', 1, new Date('2026-12-11T22:00:00-05:00'))
  assert.equal(w.starts_at, new Date('2026-12-12T21:00:00-05:00').toISOString())
})

test('9pm uses the summer offset in July', () => {
  const w = windowFromPresets('9pm', 1, new Date('2026-07-10T12:00:00-04:00'))
  assert.equal(w.starts_at, new Date('2026-07-10T21:00:00-04:00').toISOString())
})

test('late at 1am ET ends at 4am ET the same morning', () => {
  const w = windowFromPresets('now', 'late', new Date('2026-12-12T01:00:00-05:00'))
  assert.equal(w.ends_at, new Date('2026-12-12T04:00:00-05:00').toISOString())
})

test('late from a 9pm start ends at 4am ET the next morning', () => {
  const w = windowFromPresets('9pm', 'late', new Date('2026-12-11T18:00:00-05:00'))
  assert.equal(w.ends_at, new Date('2026-12-12T04:00:00-05:00').toISOString())
})

test('late from a start after 4am ET ends at 4am ET the next day', () => {
  const w = windowFromPresets('now', 'late', new Date('2026-12-12T04:30:00-05:00'))
  assert.equal(w.ends_at, new Date('2026-12-13T04:00:00-05:00').toISOString())
})
