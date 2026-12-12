import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inviteShareUrl, stripInviteParam } from './inviteLinks.ts'
import { inviteUrl, parseInviteLink } from './inviteLinks.ts'

const origin = 'https://flyer.example'
const id = '00000000-0000-4000-8000-020000000037'
const code = 'fa820a15-f0fe-4511-8b85-a802a6312b55'

test('invite URLs bind a single code to one flyer and omit unrelated query data', () => {
  const url = new URL(inviteUrl(id, code, origin + '/?merchant=1#map'))
  assert.equal(url.href, `${origin}/?flyer=${id}&invite=${code}`)
  assert.deepEqual(parseInviteLink(url), { flyerId: id, code })
  assert.equal(url.href, `${origin}/?flyer=${id}`)
  assert.equal(parseInviteLink(url), null)
})

test('encoded UUIDs are decoded once and unrelated parameters and hash survive', () => {
  const url = new URL(`${origin}/?flyer=${id.replaceAll('-', '%2D')}&invite=${code.replaceAll('-', '%2D')}&q=foo#map`)
  assert.deepEqual(parseInviteLink(url), { flyerId: id, code })
  assert.equal(url.searchParams.get('q'), 'foo')
  assert.equal(url.hash, '#map')
})

test('missing, duplicate, malformed and ambiguous invitation parameters are stripped', () => {
  const pair = `flyer=${id}&invite=${code}`
  for (const query of [
    '', `flyer=${id}`, `invite=${code}`, `flyer=bad&invite=${code}`, `flyer=${id}&invite=`,
    `${pair}%26other`, `${pair}&invite=${code}`, `${pair}&flyer=${id}`, `${pair}&crawl=1`,
    `${pair}&bilt_claimed=drop`, `${pair}&sessionId=1`, `${pair}&orderId=1`,
  ]) {
    const url = new URL(`${origin}/?${query}`)
    assert.equal(parseInviteLink(url), null)
    assert.equal(url.searchParams.has('invite'), false)
  }
  assert.throws(() => inviteUrl(id, 'malformed', origin))
})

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
