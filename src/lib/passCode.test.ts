import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PASS_GRID, passCode, passPattern } from './passCode.ts'

test('passCode is stable per seed and differs across seeds', () => {
  assert.match(passCode('drop:f1'), /^FLY-[0-9A-Z]{3}-[0-9A-Z]{4}$/)
  assert.equal(passCode('drop:f1'), passCode('drop:f1'))
  assert.notEqual(passCode('drop:f1'), passCode('crawl:f1'))
})

test('passPattern is a stable square grid with three finder squares', () => {
  const p = passPattern('crawl:c1')
  assert.equal(p.length, PASS_GRID)
  assert.ok(p.every((row) => row.length === PASS_GRID))
  assert.deepEqual(p, passPattern('crawl:c1'))
  // Finder corners: dark outer ring, light inner ring, dark centre.
  for (const [r, c] of [[0, 0], [0, PASS_GRID - 7], [PASS_GRID - 7, 0]]) {
    assert.equal(p[r][c], true)
    assert.equal(p[r + 1][c + 1], false)
    assert.equal(p[r + 3][c + 3], true)
  }
})
