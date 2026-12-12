import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatWindow, isActive, isHappeningNow, isStartingSoon, minutesUntilStart, nightKey, nyDateParts } from './time.ts'
import type { Flyer } from './types.ts'

// Fixed -05:00 offset on 2026-12-11 keeps the tests identical in any machine timezone.
function at(hhmm: string, dayOffset = 0): Date {
  return new Date(`2026-12-${String(11 + dayOffset).padStart(2, '0')}T${hhmm}:00-05:00`)
}

// An end time earlier than the start rolls to the next day.
function fl(start: string, end: string): Flyer {
  const endDay = end < start ? 1 : 0
  return {
    id: 'f1',
    title: 't',
    description: null,
    vibe: 'party',
    lat: 40.7,
    lng: -74,
    address: null,
    starts_at: at(start).toISOString(),
    ends_at: at(end, endDay).toISOString(),
    image_url: null,
    source: 'user',
    source_url: null,
    created_by: null,
    boosted: false,
  }
}

test('nightKey runs 5pm-4:59am and dates by start day', () => {
  assert.equal(nightKey(new Date('2026-12-11T23:30:00-05:00')), '2026-12-11')
  assert.equal(nightKey(new Date('2026-12-12T04:59:00-05:00')), '2026-12-11')
  assert.equal(nightKey(new Date('2026-12-12T05:00:00-05:00')), '2026-12-12')
  assert.equal(nightKey(new Date('2026-12-11T16:59:00-05:00')), '2026-12-11')
  assert.equal(nightKey(new Date('2027-01-01T01:00:00-05:00')), '2026-12-31')
})

test('nightKey uses NYC time across DST', () => {
  assert.equal(nightKey(new Date('2026-07-04T02:00:00-04:00')), '2026-07-03')
  assert.equal(nightKey(new Date('2026-07-04T05:00:00-04:00')), '2026-07-04')
})

test('nyDateParts reports NYC wall time and maps midnight to hour 0', () => {
  assert.deepEqual(nyDateParts(new Date('2026-12-11T00:05:00-05:00')), {
    year: 2026,
    month: 12,
    day: 11,
    hour: 0,
    minute: 5,
  })
})

test('isActive is false when ends_at equals now', () => {
  const f = fl('21:00', '23:00')
  assert.equal(isActive(f, at('20:00')), true)
  assert.equal(isActive(f, at('22:59')), true)
  assert.equal(isActive(f, at('23:00')), false)
})

test('isHappeningNow is true at starts_at and false at ends_at', () => {
  const f = fl('21:00', '23:00')
  assert.equal(isHappeningNow(f, at('20:59')), false)
  assert.equal(isHappeningNow(f, at('21:00')), true)
  assert.equal(isHappeningNow(f, at('22:59')), true)
  assert.equal(isHappeningNow(f, at('23:00')), false)
})

test('isStartingSoon covers the 60 minute edge', () => {
  const f = fl('21:00', '23:00')
  assert.equal(isStartingSoon(f, at('20:00')), true)
  assert.equal(isStartingSoon(f, at('19:59')), false)
  assert.equal(isStartingSoon(f, at('21:00')), false)
  assert.equal(isStartingSoon(f, at('19:30'), 90), true)
})

test('formatWindow labels each state', () => {
  assert.equal(formatWindow(fl('21:00', '23:30'), at('22:00')), 'Now · until 11:30pm')
  assert.equal(formatWindow(fl('21:00', '01:00'), at('20:35')), 'in 25 min · 9pm–1am')
  assert.equal(formatWindow(fl('23:00', '02:00'), at('20:00')), 'Later · 11pm–2am')
  assert.equal(formatWindow(fl('18:00', '19:00'), at('20:00')), 'Ended')
})

test('formatWindow handles noon and midnight', () => {
  assert.equal(formatWindow(fl('12:00', '00:00'), at('11:30')), 'in 30 min · 12pm–12am')
})

test('a flyer that crosses midnight stays active and keeps its night', () => {
  const f = fl('21:00', '01:00')
  const now = new Date('2026-12-12T00:30:00-05:00')
  assert.equal(isActive(f, now), true)
  assert.equal(isHappeningNow(f, now), true)
  assert.equal(nightKey(now), '2026-12-11')
})

test('minutesUntilStart rounds up so pin and card agree', () => {
  assert.equal(minutesUntilStart(fl('21:00', '23:00'), at('20:35')), 25)
  // 22 min 20 s before the start reads 23, never 22 or 0.
  assert.equal(minutesUntilStart(fl('21:00', '23:00'), new Date('2026-12-11T20:37:40-05:00')), 23)
  assert.equal(minutesUntilStart(fl('21:00', '23:00'), new Date('2026-12-11T20:59:40-05:00')), 1)
})
