import { createHmac } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { safeEqual } from './neighborhoodOs.ts'
import { ACCOUNT, PRODUCT, VARIANT } from './whop.ts'

const MAX_BODY = 131_072

// Whop signs with the UTF-8 bytes of the entire ws_ secret.
export function verifyWhop(secret: string, headers: Headers, body: Buffer, now: number): boolean {
  const id = headers.get('webhook-id')
  const ts = headers.get('webhook-timestamp')
  const signatures = headers.get('webhook-signature')
  if (!id || id.length > 128 || !ts || !/^\d{10}$/.test(ts) || !signatures || signatures.length > 1024) return false
  if (Math.abs(Math.floor(now / 1000) - Number(ts)) > 300) return false
  const signature = createHmac('sha256', secret).update(`${id}.${ts}.`).update(body).digest('base64')
  return signatures.split(' ').some(value => safeEqual(value, `v1,${signature}`))
}

export async function handleWhopWebhook(req: Request, secret: string | undefined, admin: () => SupabaseClient): Promise<Response> {
  if (req.method !== 'POST') return new Response(null, { status: 405 })
  if (!secret) return new Response(null, { status: 500 })
  if (Number(req.headers.get('content-length')) > MAX_BODY) return new Response(null, { status: 413 })
  const body = Buffer.from(await req.arrayBuffer())
  if (body.length > MAX_BODY) return new Response(null, { status: 413 })
  if (!verifyWhop(secret, req.headers, body, Date.now())) return new Response(null, { status: 401 })

  let event
  try {
    event = JSON.parse(body.toString())
  } catch {
    return new Response(null, { status: 400 })
  }
  const payment = event?.data
  const order = payment?.metadata?.flyer_order_id
  // Other products, checkouts without Flyer metadata and renewals need no new association.
  if (event?.type !== 'payment.succeeded' || event.account_id !== ACCOUNT || payment?.account_id !== ACCOUNT
    || payment.variant_id !== VARIANT || payment.product_id !== PRODUCT || payment.status !== 'paid'
    || payment.currency !== 'usd' || payment.subtotal?.currency !== 'usd'
    || typeof payment.subtotal.amount !== 'string' || !/^5(?:\.0{1,2})?$/.test(payment.subtotal.amount)
    || typeof order !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(order)
    || typeof payment.checkout_configuration_id !== 'string' || !/^[\w-]{1,128}$/.test(payment.checkout_configuration_id)
    || typeof payment.membership_id !== 'string' || !/^mem_\w{1,100}$/.test(payment.membership_id)
    || typeof payment.id !== 'string' || !/^pay_\w{1,100}$/.test(payment.id)) {
    return Response.json({ ignored: true })
  }

  // Claim the pending order atomically. A duplicate delivery updates zero rows.
  const { error } = await admin().from('whop_orders')
    .update({ membership_id: payment.membership_id, payment_id: payment.id })
    .eq('id', order).eq('checkout_id', payment.checkout_configuration_id)
    .is('membership_id', null).is('payment_id', null)
    .abortSignal(AbortSignal.timeout(6000))
  return new Response(null, { status: error ? 503 : 200 })
}
