import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pinDelayMs, pinRotationDeg } from './pinStyle.ts'

// Deterministic ids: 195 sequential ids plus 5 UUID-like ids built from a fixed pattern.
const uuidLike = Array.from({ length: 5 }, (_, i) => {
  const hex = (n: number) => (n * 2654435761 + i * 40503).toString(16).padStart(8, '0').slice(-8)
  return `${hex(1)}-${hex(2).slice(0, 4)}-4${hex(3).slice(1, 4)}-a${hex(4).slice(1, 4)}-${hex(5)}${hex(6).slice(0, 4)}`
})
const sampleIds = [...Array.from({ length: 195 }, (_, i) => `id-${i}`), ...uuidLike]

test('pinRotationDeg returns the same angle for the same id', () => {
  assert.equal(pinRotationDeg('event-42'), pinRotationDeg('event-42'))
})

test('pinRotationDeg keeps 200 ids within ±6 degrees', () => {
  assert.equal(sampleIds.length, 200)
  for (const id of sampleIds) {
    const deg = pinRotationDeg(id)
    assert.ok(deg >= -6 && deg <= 6, `${id} gave ${deg}`)
  }
})

test('pinDelayMs staggers by 40 ms and caps at 1200 ms', () => {
  assert.equal(pinDelayMs(0), 0)
  assert.equal(pinDelayMs(1), 40)
  assert.equal(pinDelayMs(100), 1200)
})

test('pinDelayMs treats a negative index as 0', () => {
  assert.equal(pinDelayMs(-5), 0)
})
