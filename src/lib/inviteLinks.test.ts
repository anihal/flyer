import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inviteShareUrl, parseInviteLink, stripInviteParam } from './inviteLinks.ts'

const FLYER = '00000000-0000-4000-8000-020000000037'
const CODE = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b'

test('builds an event link with the invite code', () => {
  assert.equal(inviteShareUrl(FLYER, CODE, 'https://flyer.app'), `https://flyer.app/?flyer=${FLYER}&invite=${CODE}`)
})

test('parses a flyer and invite together', () => {
  assert.deepEqual(parseInviteLink(`?flyer=${FLYER}&invite=${CODE}`), { flyerId: FLYER, code: CODE })
})

test('round-trips URL-encoded flyer ids', () => {
  const url = new URL(inviteShareUrl('a b&c', CODE, 'https://flyer.app'))
  assert.deepEqual(parseInviteLink(url.search), { flyerId: 'a b&c', code: CODE })
})

test('normalizes an upper-case code', () => {
  assert.equal(parseInviteLink(`?flyer=${FLYER}&invite=${CODE.toUpperCase()}`)?.code, CODE)
})

test('ordinary links carry no invite', () => {
  assert.equal(parseInviteLink(`?flyer=${FLYER}`), null)
  assert.equal(parseInviteLink(''), null)
})

test('missing, duplicate and malformed parameters are rejected', () => {
  for (const q of [
    `?invite=${CODE}`,
    `?flyer=&invite=${CODE}`,
    `?flyer=${FLYER}&invite=`,
    `?flyer=${FLYER}&invite=not-a-uuid`,
    `?flyer=${FLYER}&invite=${CODE}&invite=${CODE}`,
    `?flyer=${FLYER}&flyer=other&invite=${CODE}`,
    `?flyer=${FLYER}&invite=${CODE}x`,
  ]) {
    assert.equal(parseInviteLink(q), null, q)
  }
})

test('strips only the invite parameter', () => {
  assert.equal(stripInviteParam(`https://flyer.app/?flyer=${FLYER}&invite=${CODE}`), `https://flyer.app/?flyer=${FLYER}`)
  assert.equal(stripInviteParam(`https://flyer.app/?invite=${CODE}&invite=x`), 'https://flyer.app/')
  assert.equal(stripInviteParam(`https://flyer.app/?flyer=${FLYER}`), `https://flyer.app/?flyer=${FLYER}`)
})
