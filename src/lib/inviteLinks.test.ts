import { test } from 'node:test'
import assert from 'node:assert/strict'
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
