import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BILT_DISCONNECTED, addDemoPaid, confirmBiltCheckout, confirmBiltPurchase, demoCheckoutEnabled, loadBiltMemberContext, loadDemoPaid, parseBiltMemberContext, startBiltCheckout } from './bilt.ts'

const partner = (n: number) => ({ name: `Spot ${n}`, neighborhood: 'Lower East Side', offer: '3x points', url: `https://www.bilt.com/rewards/merchant/${n}` })

test('parseBiltMemberContext returns disconnected for invalid input', () => {
  for (const raw of [null, 'x', 42, {}, { connected: false }, { connected: 'true' }]) {
    assert.deepEqual(parseBiltMemberContext(raw), BILT_DISCONNECTED)
  }
})

test('parseBiltMemberContext keeps valid fields and caps partners at 3', () => {
  const ctx = parseBiltMemberContext({
    connected: true, pointsBalance: 1200, tierName: 'Blue', nextTierName: 'Silver', pointsToNextTier: 300,
    neighborhood: 'Lower East Side', partners: [partner(1), partner(2), partner(3), partner(4)], loyaltyId: 'drop-me',
  })
  assert.equal(ctx.connected, true)
  assert.equal(ctx.pointsBalance, 1200)
  assert.equal(ctx.partners.length, 3)
  assert.equal('loyaltyId' in ctx, false)
})

test('parseBiltMemberContext nulls bad fields and drops unsafe partner links', () => {
  const ctx = parseBiltMemberContext({
    connected: true, pointsBalance: -5, tierName: 7, partners: [
      { name: 'Evil', url: 'javascript:alert(1)' }, { name: '', url: partner(1).url }, { ...partner(2), offer: null },
    ],
  })
  assert.equal(ctx.pointsBalance, null)
  assert.equal(ctx.tierName, null)
  assert.deepEqual(ctx.partners, [{ ...partner(2), offer: null }])
})

test('loadBiltMemberContext is disconnected outside a Vite dev build', () => {
  assert.deepEqual(loadBiltMemberContext(), BILT_DISCONNECTED)
})

test('startBiltCheckout posts the request and returns the session', async () => {
  let seen: { url: string; init?: RequestInit } | null = null
  const fn = (async (url: string, init?: RequestInit) => {
    seen = { url, init }
    return Response.json({ sessionId: 's1', checkoutUrl: 'https://staging.biltrewards.com/checkout/s1#launchCode=x' })
  }) as unknown as typeof fetch
  const s = await startBiltCheckout({ itemType: 'drop', id: 'f1', title: 'T' }, fn)
  assert.equal(s.sessionId, 's1')
  assert.equal(seen!.url, '/api/bilt-checkout')
  assert.equal(seen!.init?.method, 'POST')
  assert.deepEqual(JSON.parse(String(seen!.init?.body)), { itemType: 'drop', id: 'f1', title: 'T' })
})

test('startBiltCheckout throws on a non-2xx status', async () => {
  const fn = (async () => Response.json({ error: 'x' }, { status: 502 })) as unknown as typeof fetch
  await assert.rejects(startBiltCheckout({ itemType: 'crawl', id: 'c', title: 'T' }, fn))
})

test('confirmBiltCheckout is true only for COMPLETED', async () => {
  const reply = (status: number, body: unknown) => (async () => Response.json(body, { status })) as unknown as typeof fetch
  assert.equal(await confirmBiltCheckout('s1', reply(200, { status: 'COMPLETED' })), true)
  assert.equal(await confirmBiltCheckout('s1', reply(200, { status: 'OPEN' })), false)
  assert.equal(await confirmBiltCheckout('s1', reply(502, { status: 'COMPLETED' })), false)
})

test('confirmBiltPurchase sends the exact item and requires an explicit match and completion', async () => {
  const confirm = (body: unknown, status = 200) => confirmBiltPurchase('s1', 'crawl', 'a&b', async (url) => {
    assert.equal(url, '/api/bilt-checkout?sessionId=s1&itemType=crawl&id=a%26b')
    return Response.json(body, { status })
  })
  assert.equal(await confirm({ status: 'COMPLETED', matched: true }), true)
  assert.equal(await confirm({ status: 'COMPLETED' }), false)
  assert.equal(await confirm({ status: 'COMPLETED', matched: false }), false)
  assert.equal(await confirm({ status: 'COMPLETED', matched: 'true' }), false)
  assert.equal(await confirm({ status: 'COMPLETED', matched: true }, 409), false)
  for (const status of ['OPEN', 'CANCELLED', 'EXPIRED', 'REVERSED']) {
    assert.equal(await confirm({ status, matched: true }), false)
  }
})

function memoryStorage() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

test('demoCheckoutEnabled is on by default and ?checkout=live switches the tab to the real redirect', () => {
  const tab = memoryStorage()
  assert.equal(demoCheckoutEnabled('', tab), true)
  assert.equal(demoCheckoutEnabled('?flyer=f1', tab), true)
  assert.equal(demoCheckoutEnabled('?checkout=live', tab), false)
  assert.equal(demoCheckoutEnabled('', tab), false)
  assert.equal(demoCheckoutEnabled('?checkout=demo', tab), true)
  assert.equal(demoCheckoutEnabled('', tab), true)
})

test('demoCheckoutEnabled works without storage and when storage throws', () => {
  assert.equal(demoCheckoutEnabled('', undefined), true)
  assert.equal(demoCheckoutEnabled('?checkout=live', undefined), false)
  const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } }
  assert.equal(demoCheckoutEnabled('?checkout=live', blocked), false)
  assert.equal(demoCheckoutEnabled('?checkout=demo', blocked), true)
  assert.equal(demoCheckoutEnabled('', blocked), true)
})

test('addDemoPaid records covered events and loadDemoPaid reads them back', () => {
  const tab = memoryStorage()
  assert.deepEqual(loadDemoPaid(tab), {})
  const drop = { itemType: 'drop' as const, itemId: 'f1', title: 'Drop' }
  const crawl = { itemType: 'crawl' as const, itemId: 'c1', title: 'Crawl' }
  const after = addDemoPaid(addDemoPaid({}, ['f1'], drop, tab), ['s1', 's2', 's3'], crawl, tab)
  assert.deepEqual(after, { f1: drop, s1: crawl, s2: crawl, s3: crawl })
  assert.deepEqual(loadDemoPaid(tab), after)
})

test('loadDemoPaid ignores bad passes and survives bad JSON or no storage', () => {
  const tab = memoryStorage()
  const good = { itemType: 'drop', itemId: 'f1', title: 'T' }
  tab.setItem('flyer.demoPaid', JSON.stringify({ a: good, b: { ...good, itemType: 'vip' }, c: { ...good, title: '' }, d: 'drop' }))
  assert.deepEqual(loadDemoPaid(tab), { a: good })
  tab.setItem('flyer.demoPaid', '{oops')
  assert.deepEqual(loadDemoPaid(tab), {})
  assert.deepEqual(loadDemoPaid(undefined), {})
  assert.deepEqual(addDemoPaid({}, ['x'], { itemType: 'drop', itemId: 'x', title: 'T' }, undefined), { x: { itemType: 'drop', itemId: 'x', title: 'T' } })
})

test('mock checkout passes stay with the account that booked', () => {
  const store = memoryStorage()
  const pass = { itemType: 'drop' as const, itemId: 'show', title: 'Afterglow' }
  addDemoPaid({}, ['show'], pass, store, 'attendee')
  assert.deepEqual(loadDemoPaid(store, 'attendee'), { show: pass })
  assert.deepEqual(loadDemoPaid(store, 'host'), {})
  assert.deepEqual(loadDemoPaid(store), {})
})
