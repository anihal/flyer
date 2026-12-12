import type { Config } from '@netlify/functions'
import { createBiltCheckout, getBiltCheckoutStatus } from './lib/biltCheckout.ts'
import type { BiltCheckoutEnv } from './lib/biltCheckout.ts'
import { commitAfterConfirm, withDropHold } from './lib/dropHolds.ts'
import { adminRpc, userIdFromToken } from './lib/supabaseAdmin.ts'

export const config: Config = { path: '/api/bilt-checkout' }

// The client never sends redirect URLs: the origin comes from the deploy URL,
// or from the request in `netlify dev`, where URL is unset.
function readEnv(req: Request): BiltCheckoutEnv {
  return {
    clientId: process.env.BILT_CHECKOUT_CLIENT_ID,
    clientSecret: process.env.BILT_CHECKOUT_CLIENT_SECRET,
    apiUrl: process.env.BILT_CHECKOUT_API_URL,
    siteOrigin: process.env.URL || new URL(req.url).origin,
  }
}

function bearer(req: Request): string {
  return req.headers.get('authorization')?.replace(/^Bearer /, '') ?? ''
}

export default async (req: Request): Promise<Response> => {
  if (req.method === 'POST') {
    let body: unknown
    try {
      body = await req.json()
    } catch {
      return Response.json({ error: 'Body must be JSON' }, { status: 400 })
    }
    const mint = () => createBiltCheckout(body, readEnv(req))
    const { itemType, id } = (body ?? {}) as { itemType?: unknown; id?: unknown }
    const rpc = adminRpc()
    // Capacity-capped drops hold a seat for three minutes. Everything else is unchanged.
    if (!rpc || itemType !== 'drop' || typeof id !== 'string') return mint()
    return withDropHold({ rpc, flyerId: id, resolveUser: () => userIdFromToken(bearer(req)), mint })
  }
  if (req.method === 'GET') {
    const params = new URL(req.url).searchParams
    const sessionId = params.get('sessionId') ?? ''
    const res = await getBiltCheckoutStatus(sessionId, readEnv(req), fetch, {
      itemType: params.get('itemType'), id: params.get('id'),
    })
    const rpc = adminRpc()
    if (rpc && res.ok && params.get('itemType') === 'drop') {
      const body = await res.clone().json() as { status?: unknown; matched?: unknown }
      if (body.status === 'COMPLETED' && body.matched === true) {
        // 'unknown' means an uncapped drop. Report the seat outcome so the client can show an oversold payment.
        const seat = await commitAfterConfirm(rpc, sessionId)
        if (seat && seat !== 'unknown') return Response.json({ ...body, seat }, { status: res.status })
      }
    }
    return res
  }
  return Response.json({ error: 'Method not allowed' }, { status: 405, headers: { allow: 'GET, POST' } })
}
