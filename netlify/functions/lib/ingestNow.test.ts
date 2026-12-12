import assert from 'node:assert/strict'
import { test } from 'node:test'
import ingestNow from '../ingest-now.mts'

function request(method: string, secret?: string): Request {
  return new Request('https://flyer.test/api/ingest-now', {
    method, headers: secret ? { 'x-ingest-secret': secret } : {},
  })
}

test('manual ingest rejects unsupported methods and fails closed without a secret', async () => {
  const original = process.env
  try {
    process.env = {}
    const get = await ingestNow(request('GET'))
    assert.equal(get.status, 405)
    assert.equal(get.headers.get('allow'), 'POST')
    assert.equal((await ingestNow(request('POST', 'example'))).status, 500)
    process.env.INGEST_SECRET = 'example'
    for (const wrong of [undefined, 'short', 'another', 'éxample']) {
      assert.equal((await ingestNow(request('POST', wrong))).status, 401)
    }
  } finally {
    process.env = original
  }
})
