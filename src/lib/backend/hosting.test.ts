import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DJ_ID, SET_ID } from '../../data/demoNight.ts'
import { createLocalBackend } from './local.ts'

test('only the DJ can edit the set and its booking identity survives', async () => {
  const now = new Date('2026-12-12T18:00:00-05:00')
  const dj = createLocalBackend(now, 'dj')
  const tony = createLocalBackend(now, 'tony')
  const shows = await dj.listHosted()
  assert.equal(shows.length, 10)
  const show = shows.find(f => f.id === SET_ID)!
  await assert.rejects(tony.editFlyer(show.id, show))
  const next = await dj.editFlyer(show.id, { ...show, title: 'New mix' })
  assert.equal(next.id, show.id)
  assert.equal(next.created_by, DJ_ID)
  assert.equal(next.boosted, true)
  assert.equal((await dj.listHosted()).find(f => f.id === SET_ID)?.title, 'New mix')
})
