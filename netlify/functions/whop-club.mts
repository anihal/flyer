import type { Config } from '@netlify/functions'
import { getAdminClient, userIdFromToken } from './lib/supabaseAdmin.ts'
import { activeMember, checkoutUrl, checkVinylPrice, createCheckout } from './lib/whop.ts'
import type { WhopOrder } from '../../src/lib/types.ts'
import { hasVinylClub, liveOfferId, VINYL_FLYER } from '../../src/lib/vinylClub.ts'

export const config: Config = { path: '/api/whop-club' }

const drop = [
  'Side A · After sunset',
  '01  Roy Ayers Ubiquity — Everybody Loves the Sunshine',
  '02  Patrice Rushen — Forget Me Nots',
  '03  The Blackbyrds — Walking in Rhythm',
  'Side B · Last train',
  '04  Cymande — Bra',
  '05  ESG — Moody',
  '06  Loose Joints — Is It All Over My Face?',
].join('\n')

function reply(data: object, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

async function club(user: string, key: string, purchase: boolean, flyerId: string) {
  const db = getAdminClient()
  const { data: orders, error } = await db.from('whop_orders')
    .select('id,checkout_id,membership_id,payment_id').eq('user_id', user)
    .not('checkout_id', 'is', null).order('created_at', { ascending: false }).limit(2)
    .abortSignal(AbortSignal.timeout(5000))
  if (error) throw error
  const paid = orders.find(o => o.membership_id && o.payment_id)
  if (paid && await activeMember(key, paid.id, paid.membership_id)) {
    return reply({ status: 'active', drop })
  }
  const pending = orders[0] && !orders[0].membership_id ? orders[0] : null
  if (!purchase) return reply({ status: pending ? 'pending' : 'available' })

  const { data: flyer, error: flyerError } = await db.from('flyers').select('*')
    .eq('id', flyerId).abortSignal(AbortSignal.timeout(5000)).maybeSingle()
  if (flyerError || !flyer || !hasVinylClub(flyer, new Date())) return reply({ error: 'Offer unavailable' }, 409)
  await checkVinylPrice()
  if (pending) return reply({ url: checkoutUrl(pending.checkout_id) })

  const id = crypto.randomUUID()
  const checkout = await createCheckout(key, id, fetch, flyerId)
  const order: Pick<WhopOrder, 'id' | 'user_id' | 'checkout_id'> = { id, user_id: user, checkout_id: checkout }
  const result = await db.from('whop_orders').insert(order)
    .abortSignal(AbortSignal.timeout(5000))
  // Concurrent tabs can create two configurations. Only expose the saved one.
  if (result.error?.code === '23505') {
    const { data } = await db.from('whop_orders').select('checkout_id').eq('user_id', user)
      .is('membership_id', null).abortSignal(AbortSignal.timeout(5000)).maybeSingle()
    if (data?.checkout_id) return reply({ url: checkoutUrl(data.checkout_id) })
  }
  if (result.error) throw result.error
  return reply({ url: checkoutUrl(checkout) })
}

export default async (req: Request): Promise<Response> => {
  if (!['GET', 'POST'].includes(req.method)) return reply({}, 405)
  const flyerId = new URL(req.url).searchParams.get('flyer') ?? VINYL_FLYER
  if (!liveOfferId(flyerId)) return reply({ error: 'Offer unavailable' }, 409)
  const key = process.env.WHOP_API_KEY
  if (!key || !process.env.WHOP_WEBHOOK_SECRET) return reply({}, 503)
  const user = await userIdFromToken(req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '')
  if (!user) return reply({}, 401)
  try {
    return await club(user, key, req.method === 'POST', flyerId)
  } catch {
    return reply({ error: 'Club unavailable' }, 502)
  }
}
