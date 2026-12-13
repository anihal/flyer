import { liveOfferId, VINYL_FLYER } from '../../../src/lib/vinylClub.ts'

export const VARIANT = 'plan_WbWg3TPM009B1'
export const PRODUCT = 'prod_gULUf3pU7l2Yg'
export const ACCOUNT = 'biz_bYVgpGpiZHiPuN'
const API = 'https://api.whop.com/api/v1/'

interface Plan {
  id: string
  product?: { id: string }
  billing_period: number
  currency: string
  renewal_price: number
  initial_price_due?: { currency: string; amount: string }
  trial_period_days: number | null
  visibility: string
}

export async function checkVinylPrice(request = fetch): Promise<void> {
  const response = await request(API + 'variants/' + VARIANT, {
    signal: AbortSignal.timeout(6000), redirect: 'error',
  })
  if (!response.ok) throw new Error('Whop unavailable')
  const plan = await response.json() as Plan
  if (plan.id !== VARIANT || plan.product?.id !== PRODUCT
    || plan.billing_period !== 30 || plan.currency !== 'usd' || plan.renewal_price !== 5
    || plan.initial_price_due?.currency !== 'usd' || Number(plan.initial_price_due.amount) !== 5
    || plan.trial_period_days || !['visible', 'hidden'].includes(plan.visibility)) {
    throw new Error('Whop offer changed')
  }
}

async function whop(key: string, path: string, request: typeof fetch, body?: object) {
  const response = await request(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Api-Version-Date': '2026-12-09-3' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(6000), redirect: 'error',
  })
  if (!response.ok) throw new Error('Whop request failed')
  return response.json()
}

export function checkoutUrl(id: string) {
  if (!/^ch_[a-zA-Z0-9]{1,100}$/.test(id)) throw new Error('Invalid checkout ID')
  return `https://whop.com/checkout/${id}/`
}

export async function createCheckout(key: string, order: string, request = fetch, flyerId = VINYL_FLYER) {
  if (!liveOfferId(flyerId)) throw new Error('Offer unavailable')
  const checkout = await whop(key, 'checkout_configurations', request, {
    account_id: ACCOUNT, variant_id: VARIANT, metadata: { flyer_order_id: order },
    redirect_url: 'https://flyer-nyc.netlify.app/?flyer=' + encodeURIComponent(flyerId),
  }) as { id: string; purchase_url: string; variant?: { id: string }; mode: string }
  if (checkout.variant?.id !== VARIANT || checkout.mode !== 'payment'
    || checkout.purchase_url !== checkoutUrl(checkout.id)) throw new Error('Unexpected checkout')
  return checkout.id
}

export async function activeMember(key: string, order: string, id: string, request = fetch) {
  if (!/^mem_\w{1,100}$/.test(id)) return false
  const member = await whop(key, 'memberships/' + id, request) as {
    id: string; status: string; account?: { id: string }; product_id: string; variant_id: string
    metadata?: { flyer_order_id: string }; current_period_end: string
  }
  return member.id === id && member.status === 'active' && member.account?.id === ACCOUNT
    && member.product_id === PRODUCT && member.variant_id === VARIANT
    && member.metadata?.flyer_order_id === order && Date.parse(member.current_period_end) > Date.now()
}
