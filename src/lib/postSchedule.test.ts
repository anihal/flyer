import assert from 'node:assert/strict'
import { test } from 'node:test'
import { exactSchedule, nyInput } from './postSchedule.ts'

const now = new Date('2026-01-01T00:00:00Z')

test('exact New York times cross midnight and change offsets independently', () => {
  assert.deepEqual(exactSchedule('2026-03-07T23:45', '2026-03-08T03:15', now), {
    starts_at: '2026-03-08T04:45:00.000Z',
    ends_at: '2026-03-08T07:15:00.000Z',
  })
})

test('reject invalid dates, missing times, spring gaps, reversed and expired schedules', () => {
  for (const invalid of ['', '2026-02-30T12:00', '2026-03-08T02:30', '2026-03-08T25:00']) {
    assert.equal(typeof exactSchedule(invalid, '2026-03-09T12:00', now), 'string')
  }
  for (const end of ['2026-01-01T12:00', '2026-01-01T11:00']) {
    assert.equal(typeof exactSchedule('2026-01-01T12:00', end, now), 'string')
  }
  assert.equal(typeof exactSchedule('2025-12-31T17:00', '2025-12-31T19:00', now), 'string')
})

test('editing preserves unchanged instants even in the repeated hour', () => {
  const initial = { starts_at: '2026-11-01T06:30:45.123Z', ends_at: '2026-11-01T08:30:15Z' }
  const start = nyInput(initial.starts_at)
  assert.equal(start, '2026-11-01T01:30')
  assert.deepEqual(exactSchedule(start, nyInput(initial.ends_at), now, initial), initial)
  assert.deepEqual(exactSchedule(start, '2026-11-01T04:00', now, initial), {
    ...initial, ends_at: '2026-11-01T09:00:00.000Z',
  })
})
