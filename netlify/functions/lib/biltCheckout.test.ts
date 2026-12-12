import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createBiltCheckout, getBiltCheckoutStatus } from './biltCheckout.ts'
import type { BiltCheckoutEnv } from './biltCheckout.ts'

const SECRET = 'test-secret-value'
const TOKEN = 'test-access-token'
const SESSION_ID = '0b6f9a52-3c1e-4d7a-9f2b-1a2b3c4d5e6f'
const env: BiltCheckoutEnv = { clientId: 'cid', clientSecret: SECRET, siteOrigin: 'https://flyer.test' }

interface Call { url: string; init: RequestInit }

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

// Answers the token call, then the Bilt API call, and records both.
function fakeFetch(apiResponse: () => Response, tokenStatus = 200): { calls: Call[]; fn: typeof fetch } {
  const calls: Call[] = []
  const fn = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input)
    calls.push({ url, init })
    if (url.includes('/openid-connect/token')) {
      return tokenStatus === 200 ? json(200, { access_token: TOKEN }) : json(tokenStatus, { error: 'nope' })
    }
    return apiResponse()
  }) as typeof fetch
  return { calls, fn }
}

const openSession = () => json(200, { data: { sessionId: SESSION_ID, launchCode: 'LC123', status: 'OPEN' } })

test('missing client ID or secret returns 500 without calling Bilt', async () => {
  for (const bad of [{ ...env, clientId: undefined }, { ...env, clientSecret: '' }]) {
    const { calls, fn } = fakeFetch(openSession)
    const res = await createBiltCheckout({ itemType: 'drop', id: 'x', title: 'T' }, bad, fn)
    assert.equal(res.status, 500)
    const status = await getBiltCheckoutStatus(SESSION_ID, bad, fn)
    assert.equal(status.status, 500)
    assert.equal(calls.length, 0)
  }
})

test('invalid body returns 400', async () => {
  const bodies: unknown[] = [
    null, 'x', {}, { id: 'x', title: 'T' }, { itemType: 'drop', title: 'T' },
    { itemType: 'drop', id: 'x' }, { itemType: 'ticket', id: 'x', title: 'T' }, { itemType: 'drop', id: '', title: 'T' },
  ]
  for (const body of bodies) {
    const { calls, fn } = fakeFetch(openSession)
    const res = await createBiltCheckout(body, env, fn)
    assert.equal(res.status, 400, JSON.stringify(body))
    assert.equal(calls.length, 0)
  }
})

test('drop body mints a token and creates a session', async () => {
  const { calls, fn } = fakeFetch(openSession)
  const res = await createBiltCheckout({ itemType: 'drop', id: 'f1', title: 'Rooftop Jam' }, env, fn)
  assert.equal(res.status, 200)

  assert.equal(calls.length, 2)
  const tokenBody = new URLSearchParams(String(calls[0].init.body))
  assert.equal(tokenBody.get('grant_type'), 'client_credentials')
  assert.equal(tokenBody.get('client_id'), 'cid')
  assert.equal(tokenBody.get('client_secret'), SECRET)

  const create = calls[1]
  assert.equal(create.url, 'https://staging.partnerapi.biltrewards.com/partner/checkout/v1/checkout-sessions')
  assert.equal(create.init.method, 'POST')
  const headers = new Headers(create.init.headers)
  assert.equal(headers.get('authorization'), `Bearer ${TOKEN}`)
  assert.ok(headers.get('idempotency-key'))
  const body = JSON.parse(String(create.init.body))
  assert.equal(body.lineItems.length, 1)
  assert.equal(body.lineItems[0].integratorSkuId, 'flyer_drop')
  assert.equal(body.lineItems[0].title, 'Rooftop Jam')
  assert.equal(body.redirectOverrides.paymentSuccess, 'https://flyer.test/?flyer=f1&bilt_claimed=drop')
  assert.equal(body.redirectOverrides.sessionCancel, 'https://flyer.test/')
  assert.equal(body.redirectOverrides.sessionExpired, 'https://flyer.test/')
  assert.match(body.orderId, /^flyer_drop_f1_\d+$/)

  assert.deepEqual(await res.json(), {
    sessionId: SESSION_ID,
    checkoutUrl: `https://staging.biltrewards.com/checkout/${SESSION_ID}#launchCode=LC123`,
  })
})

test('crawl body uses the crawl pass SKU and crawl redirect', async () => {
  const { calls, fn } = fakeFetch(openSession)
  const res = await createBiltCheckout({ itemType: 'crawl', id: 'c 1', title: 'Welcome Crawl' }, env, fn)
  assert.equal(res.status, 200)
  const body = JSON.parse(String(calls[1].init.body))
  assert.equal(body.lineItems[0].integratorSkuId, 'flyer_crawl_pass')
  assert.equal(body.redirectOverrides.paymentSuccess, 'https://flyer.test/?crawl=c%201&bilt_claimed=crawl')
})

test('each attempt gets its own idempotency key', async () => {
  const { calls, fn } = fakeFetch(openSession)
  await createBiltCheckout({ itemType: 'drop', id: 'f1', title: 'T' }, env, fn)
  await createBiltCheckout({ itemType: 'drop', id: 'f1', title: 'T' }, env, fn)
  const keys = [calls[1], calls[3]].map((c) => new Headers(c.init.headers).get('idempotency-key'))
  assert.notEqual(keys[0], keys[1])
})

test('apiUrl overrides the staging API base', async () => {
  const { calls, fn } = fakeFetch(openSession)
  await createBiltCheckout({ itemType: 'drop', id: 'f1', title: 'T' }, { ...env, apiUrl: 'https://api.example.test' }, fn)
  assert.equal(calls[1].url, 'https://api.example.test/partner/checkout/v1/checkout-sessions')
})

test('getBiltCheckoutStatus rejects a non-UUID sessionId', async () => {
  for (const id of ['', 'abc', '../x', `${SESSION_ID}/x`]) {
    const { calls, fn } = fakeFetch(openSession)
    const res = await getBiltCheckoutStatus(id, env, fn)
    assert.equal(res.status, 400)
    assert.equal(calls.length, 0)
  }
})

test('getBiltCheckoutStatus returns only the status', async () => {
  const { calls, fn } = fakeFetch(() => json(200, { data: { sessionId: SESSION_ID, status: 'COMPLETED', launchCode: 'x' } }))
  const res = await getBiltCheckoutStatus(SESSION_ID, env, fn)
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { status: 'COMPLETED' })
  assert.equal(calls[1].url, `https://staging.partnerapi.biltrewards.com/partner/checkout/v1/checkout-sessions/${SESSION_ID}`)
  assert.equal(new Headers(calls[1].init.headers).get('authorization'), `Bearer ${TOKEN}`)
})

test('Bilt errors return 502 without leaking the secret or token', async () => {
  const cases: Array<{ token: number; api: number }> = [
    { token: 401, api: 200 }, { token: 500, api: 200 },
    { token: 200, api: 401 }, { token: 200, api: 403 }, { token: 200, api: 404 }, { token: 200, api: 503 },
  ]
  for (const c of cases) {
    const leaky = () => json(c.api, { error: `bad ${SECRET} ${TOKEN}` })
    const { fn } = fakeFetch(c.api === 200 ? openSession : leaky, c.token)
    for (const res of [
      await createBiltCheckout({ itemType: 'drop', id: 'x', title: 'T' }, env, fn),
      await getBiltCheckoutStatus(SESSION_ID, env, fn),
    ]) {
      assert.equal(res.status, 502, JSON.stringify(c))
      const text = await res.text()
      assert.ok(!text.includes(SECRET) && !text.includes(TOKEN))
    }
  }
})

test('a malformed Bilt success body returns 502', async () => {
  const { fn } = fakeFetch(() => json(200, { data: { status: 'OPEN' } }))
  const res = await createBiltCheckout({ itemType: 'drop', id: 'x', title: 'T' }, env, fn)
  assert.equal(res.status, 502)
})

test('a network failure returns 502', async () => {
  const fn = (async () => { throw new TypeError('fetch failed') }) as typeof fetch
  const res = await createBiltCheckout({ itemType: 'drop', id: 'x', title: 'T' }, env, fn)
  assert.equal(res.status, 502)
})

test('a non-JSON Bilt success body returns 502', async () => {
  const { fn } = fakeFetch(() => new Response('<html>gateway</html>', { status: 200 }))
  const res = await createBiltCheckout({ itemType: 'drop', id: 'x', title: 'T' }, env, fn)
  assert.equal(res.status, 502)
  assert.equal(await res.text(), JSON.stringify({ error: 'Bilt Checkout is unavailable' }))
})

test('purchase verification matches the original order for a drop or crawl with underscores', async () => {
  for (const itemType of ['drop', 'crawl'] as const) {
    const item = { itemType, id: 'night_42' }
    const { calls, fn } = fakeFetch(openSession)
    await createBiltCheckout({ ...item, title: 'Night out' }, env, fn)
    const { orderId } = JSON.parse(String(calls[1].init.body))
    const read = fakeFetch(() => json(200, { data: { sessionId: SESSION_ID, status: 'COMPLETED', orderId } }))
    const result = await getBiltCheckoutStatus(SESSION_ID, env, read.fn, item)
    assert.equal(result.status, 200)
    assert.deepEqual(await result.json(), { status: 'COMPLETED', matched: true })
  }
})

test('purchase verification rejects a different item, prefix, type, or session and missing or malformed orders', async () => {
  const item = { itemType: 'drop', id: 'night' }
  const completed = { sessionId: SESSION_ID, status: 'COMPLETED', orderId: 'flyer_drop_night_1797091200000' }
  for (const change of [
    { orderId: 'flyer_drop_other_1797091200000' }, { orderId: 'flyer_drop_night_42_1797091200000' },
    { orderId: 'flyer_crawl_night_1797091200000' }, { orderId: 'flyer_drop_night_invalid' },
    { orderId: undefined }, { sessionId: undefined }, { sessionId: crypto.randomUUID() },
  ]) {
    const { fn } = fakeFetch(() => json(200, { data: { ...completed, ...change } }))
    const result = await getBiltCheckoutStatus(SESSION_ID, env, fn, item)
    assert.equal(result.ok, false)
    assert.ok(!(await result.text()).includes('COMPLETED'))
  }
})

test('a missing or invalid purchase target fails before contacting Bilt', async () => {
  const { calls, fn } = fakeFetch(openSession)
  for (const item of [{ itemType: null, id: null }, { itemType: 'drop', id: '' }, { itemType: 'ticket', id: 'x' }]) {
    assert.equal((await getBiltCheckoutStatus(SESSION_ID, env, fn, item)).status, 400)
  }
  assert.equal(calls.length, 0)
})

test('an unused expired launch retries once with the same session, key and request body', async () => {
  const expired = { sessionId: SESSION_ID, status: 'OPEN', launchCode: 'old', launchCodeExpiresAt: '2020-01-01T00:00:00Z' }
  const renewed = { ...expired, launchCode: 'fresh', launchCodeExpiresAt: new Date(Date.now() + 300000).toISOString() }
  for (const retry of [renewed, expired, { ...renewed, sessionId: crypto.randomUUID() }, { ...renewed, status: 'CANCELLED' }]) {
    let attempt = 0
    const { calls, fn } = fakeFetch(() => json(200, { data: attempt++ === 0 ? expired : retry }))
    const result = await createBiltCheckout({ itemType: 'drop', id: 'x', title: 'T' }, env, fn)
    assert.equal(calls.length, 3)
    assert.equal(calls[1].init.body, calls[2].init.body)
    assert.deepEqual(calls[1].init.headers, calls[2].init.headers)
    if (retry === renewed) {
      assert.equal(result.status, 200)
      assert.deepEqual(await result.json(), {
        sessionId: SESSION_ID, checkoutUrl: `https://staging.biltrewards.com/checkout/${SESSION_ID}#launchCode=fresh`,
      })
    } else {
      assert.equal(result.status, 502)
    }
  }
})

test('a closed session cannot renew an expired launch', async () => {
  const { calls, fn } = fakeFetch(() => json(200, { data: {
    sessionId: SESSION_ID, status: 'COMPLETED', launchCode: 'old', launchCodeExpiresAt: '2020-01-01T00:00:00Z',
  } }))
  const result = await createBiltCheckout({ itemType: 'crawl', id: 'x', title: 'T' }, env, fn)
  assert.equal(result.status, 502)
  assert.equal(calls.length, 2)
})
