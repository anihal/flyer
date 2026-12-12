import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groupPins } from './pinGroups.ts'

function pin(id: string, left = 0, top = 0) {
  return { id, left, top, right: left + 96, bottom: top + 60 }
}

test('identical pins retain the supplied priority, including the first as primary', () => {
  const pins = [pin('selected'), pin('stop'), pin('boost'), pin('a')]
  assert.deepEqual(groupPins(pins), [{ primaryId: 'selected', ids: pins.map((p) => p.id) }])
})

test('touching edges do not obscure another button', () => {
  const pins = [pin('a'), pin('b', 96), pin('c', 0, 60)]
  assert.deepEqual(groupPins(pins), pins.map(({ id }) => ({ primaryId: id, ids: [id] })))
})

test('zooming apart reveals individual pins', () => {
  assert.equal(groupPins([pin('a'), pin('b', 60)]).length, 1)
  assert.equal(groupPins([pin('a'), pin('b', 120)]).length, 2)
})

test('a pin overlapping two primaries joins only the first, and hidden pins do not obscure others', () => {
  const pins = [pin('a'), pin('b', 140), pin('c', 70), pin('d', 70, 55)]
  assert.deepEqual(groupPins(pins), [
    { primaryId: 'a', ids: ['a', 'c', 'd'] },
    { primaryId: 'b', ids: ['b'] },
  ])
  assert.equal(groupPins([pin('a'), pin('c', 70), pin('b', 140)]).length, 2)
})
