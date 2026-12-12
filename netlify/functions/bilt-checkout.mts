import type { Config } from '@netlify/functions'
import { createBiltCheckout, getBiltCheckoutStatus } from './lib/biltCheckout.ts'
import type { BiltCheckoutEnv } from './lib/biltCheckout.ts'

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

export default async (req: Request): Promise<Response> => {
  if (req.method === 'POST') {
    let body: unknown
    try {
      body = await req.json()
    } catch {
      return Response.json({ error: 'Body must be JSON' }, { status: 400 })
    }
    return createBiltCheckout(body, readEnv(req))
  }
  if (req.method === 'GET') {
    const params = new URL(req.url).searchParams
    return getBiltCheckoutStatus(params.get('sessionId') ?? '', readEnv(req), fetch, {
      itemType: params.get('itemType'), id: params.get('id'),
    })
  }
  return Response.json({ error: 'Method not allowed' }, { status: 405, headers: { allow: 'GET, POST' } })
}
