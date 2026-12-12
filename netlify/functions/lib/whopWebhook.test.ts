import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { handleWhopWebhook, verifyWhop } from './whopWebhook.ts'

const secret = 'ws_' + '0123456789abcdef'.repeat(4)
const order = 'a7f7021d-badb-4be2-85ad-225798f33f16'
const account = 'biz_bYVgpGpiZHiPuN'
const payment = {
  account_id: account, id: 'pay_first', status: 'paid', membership_id: 'mem_first',
  checkout_configuration_id: 'ch_first', metadata: { flyer_order_id: order },
  variant_id: 'plan_WbWg3TPM009B1', product_id: 'prod_gULUf3pU7l2Yg',
  currency: 'usd', subtotal: { currency: 'usd', amount: '5.00' },
}

function request(overrides = {}) {
  const body = JSON.stringify({ type: 'payment.succeeded', account_id: account, data: { ...payment, ...overrides } })
  const ts = String(Math.floor(Date.now() / 1000))
  const signature = createHmac('sha256', secret).update(`msg_test.${ts}.${body}`).digest('base64')
  return new Request('https://example.org', { method: 'POST', body, headers: {
    'webhook-id': 'msg_test', 'webhook-timestamp': ts, 'webhook-signature': `v1,${signature}`,
  } })
}

test('Whop published signature vector verifies only for the original bytes within five minutes', () => {
  // https://docs.whop.com/developer/guides/webhooks#verify-without-an-sdk
  const id = 'msg_bQPHmO2eBnHYtWWuxAN9K3Xd'
  const body = Buffer.from(JSON.stringify({ id, type: 'payment.succeeded', api_version: 'v1' }))
  const headers = new Headers({
    'webhook-id': id, 'webhook-timestamp': '1786381404',
    'webhook-signature': 'v1,046B11XXOpx7zrQSTM+XYW8FwYZ+NqHCuvMDAF5Wr/A=',
  })
  const now = 1786381404000
  assert.ok(verifyWhop(secret, headers, body, now))
  assert.ok(!verifyWhop(secret, headers, Buffer.from(body + ' '), now))
  assert.ok(!verifyWhop(secret, headers, body, now + 301000))
  assert.ok(!verifyWhop(secret, headers, body, now - 301000))
})

test('rejects invalid signatures and ignores unrelated payments before accessing Supabase', async () => {
  const admin = () => assert.fail('unexpected database call')
  assert.equal((await handleWhopWebhook(request(), 'wrong', admin)).status, 401)
  for (const other of [
    { account_id: 'biz_other' }, { product_id: 'prod_other' }, { variant_id: 'plan_other' },
    { currency: 'eur' }, { subtotal: { currency: 'usd', amount: '1' } }, { metadata: {} },
    { checkout_configuration_id: null }, { membership_id: null }, { status: 'pending' },
  ]) {
    assert.deepEqual(await (await handleWhopWebhook(request(other), secret, admin)).json(), { ignored: true })
  }
})

test('each delivery only targets the matching unclaimed order and retries database failures', async () => {
  const calls: Request[] = []
  const client = createClient('https://example.org', 'test', { global: {
    fetch: async (url, init) => {
      calls.push(new Request(url, init))
      return new Response(null, { status: calls.length === 1 ? 403 : 204 })
    },
  } })
  for (const status of [503, 200, 200]) {
    assert.equal((await handleWhopWebhook(request(), secret, () => client)).status, status)
  }
  assert.equal(calls.length, 3)
  for (const call of calls) {
    const url = new URL(call.url)
    assert.equal(call.method, 'PATCH')
    assert.equal(url.pathname, '/rest/v1/whop_orders')
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      id: 'eq.' + order, checkout_id: 'eq.ch_first', membership_id: 'is.null', payment_id: 'is.null',
    })
    assert.deepEqual(await call.json(), { membership_id: 'mem_first', payment_id: 'pay_first' })
  }
})
