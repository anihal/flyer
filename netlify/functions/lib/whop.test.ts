import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activeMember, checkVinylPrice, createCheckout } from './whop.ts'

const plan = {
  id: 'plan_WbWg3TPM009B1', product: { id: 'prod_gULUf3pU7l2Yg' },
  billing_period: 30, currency: 'usd', renewal_price: 5,
  initial_price_due: { currency: 'usd', amount: '5.00' }, visibility: 'hidden',
}

test('Whop checkout requires the advertised subscription and initial charge', async () => {
  await checkVinylPrice(async () => Response.json(plan))
  for (const change of [
    { id: 'other' }, { product: null }, { billing_period: 7 }, { currency: 'eur' },
    { renewal_price: 6 }, { initial_price_due: { currency: 'usd', amount: '7.00' } },
    { visibility: 'archived' }, { trial_period_days: 1 },
  ]) {
    await assert.rejects(checkVinylPrice(async () => Response.json({ ...plan, ...change })))
  }
  await assert.rejects(checkVinylPrice(async () => new Response(null, { status: 503 })))
})

test('checkout binds the order to the fixed variant and rejects a substituted destination', async () => {
  const result = {
    id: 'ch_test', purchase_url: 'https://whop.com/checkout/ch_test/',
    variant: { id: plan.id }, mode: 'payment',
  }
  assert.equal(await createCheckout('key', 'order', async (_, init) => {
    const body = JSON.parse(String(init?.body))
    assert.equal(body.metadata.flyer_order_id, 'order')
    assert.equal(body.variant_id, plan.id)
    assert.equal(new URL(body.redirect_url).origin, 'https://flyer-nyc.netlify.app')
    return Response.json(result)
  }), result.id)
  for (const change of [{ purchase_url: 'https://whop.com.example.org/' }, { variant: null }, { mode: 'setup' }]) {
    await assert.rejects(createCheckout('key', 'order', async () => Response.json({ ...result, ...change })))
  }
})

test('private set requires a current membership matching seller, order, product and variant', async () => {
  const member = {
    id: 'mem_test', status: 'active', account: { id: 'biz_bYVgpGpiZHiPuN' },
    product_id: plan.product.id, variant_id: plan.id, metadata: { flyer_order_id: 'order' },
    current_period_end: new Date(Date.now() + 86400000).toISOString(),
  }
  const check = (change: object) => activeMember('key', 'order', member.id, async () => Response.json({ ...member, ...change }))
  assert.equal(await check({}), true)
  for (const change of [
    { id: 'mem_other' }, { status: 'canceled' }, { status: 'past_due' }, { account: null },
    { variant_id: 'other' }, { product_id: 'other' }, { metadata: { flyer_order_id: 'other' } },
    { current_period_end: '2000-01-01T00:00:00Z' },
  ]) assert.equal(await check(change), false)
  await assert.rejects(activeMember('key', 'order', member.id, async () => new Response(null, { status: 502 })))
})
