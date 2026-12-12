// Server-side Bilt Checkout (staging, guest mode). Only bilt-checkout.mts calls this.
// The browser never sees the client secret, the access token, or a raw Bilt body.

export type BiltItemType = 'drop' | 'crawl'
export interface BiltCheckoutRequest { itemType: BiltItemType; id: string; title: string }
export interface BiltCheckoutEnv { clientId?: string; clientSecret?: string; apiUrl?: string; siteOrigin: string }
export interface BiltCheckoutSession { sessionId: string; checkoutUrl: string }

const TOKEN_URL = 'https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token'
const DEFAULT_API_URL = 'https://staging.partnerapi.biltrewards.com'
const CHECKOUT_PAGE = 'https://staging.biltrewards.com/checkout'
const SESSIONS_PATH = '/partner/checkout/v1/checkout-sessions'
const TIMEOUT_MS = 8000
const MAX_ID = 200
const MAX_TITLE = 200
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SKU: Record<BiltItemType, string> = { drop: 'flyer_drop', crawl: 'flyer_crawl_pass' }

class BiltUpstreamError extends Error {}

function reply(status: number, body: unknown): Response {
  return Response.json(body, { status })
}

function isText(v: unknown, max: number): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= max
}

function parseRequest(body: unknown): BiltCheckoutRequest | null {
  if (typeof body !== 'object' || body === null) return null
  const { itemType, id, title } = body as Record<string, unknown>
  if (itemType !== 'drop' && itemType !== 'crawl') return null
  if (!isText(id, MAX_ID) || !isText(title, MAX_TITLE)) return null
  return { itemType, id, title }
}

function hasCredentials(env: BiltCheckoutEnv): env is BiltCheckoutEnv & { clientId: string; clientSecret: string } {
  return Boolean(env.clientId && env.clientSecret)
}

// Throws BiltUpstreamError on a non-2xx status or a network failure. Logs the status only.
async function callBilt(fetchFn: typeof fetch, label: string, url: string, init: RequestInit): Promise<unknown> {
  let res: Response
  try {
    res = await fetchFn(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch {
    console.error(`bilt-checkout: ${label} network error`)
    throw new BiltUpstreamError(label)
  }
  if (!res.ok) {
    console.error(`bilt-checkout: ${label} returned ${res.status}`)
    throw new BiltUpstreamError(label)
  }
  try {
    return await res.json()
  } catch {
    // A JSON SyntaxError quotes the raw body, so log the label only.
    console.error(`bilt-checkout: ${label} returned invalid JSON`)
    throw new BiltUpstreamError(label)
  }
}

// Mint one token per invocation: it lasts 15 min, and functions are short-lived.
async function mintToken(env: { clientId: string; clientSecret: string }, fetchFn: typeof fetch): Promise<string> {
  const form = new URLSearchParams({ grant_type: 'client_credentials', client_id: env.clientId, client_secret: env.clientSecret })
  const body = await callBilt(fetchFn, 'token', TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  })
  const token = (body as { access_token?: unknown } | null)?.access_token
  if (typeof token !== 'string' || !token) throw new BiltUpstreamError('token')
  return token
}

function sessionBody(req: BiltCheckoutRequest, siteOrigin: string): unknown {
  const param = req.itemType === 'drop' ? 'flyer' : 'crawl'
  const home = `${siteOrigin}/`
  return {
    integratorCustomerId: 'flyer_guest',
    orderId: `flyer_${req.itemType}_${req.id}_${Date.now()}`,
    lineItems: [{
      integratorSkuId: SKU[req.itemType], title: req.title, lineItemType: 'PRODUCT',
      quantity: 1, unitPriceCents: 100, amountCents: 100, currency: 'USD',
    }],
    redirectOverrides: {
      paymentSuccess: `${home}?${param}=${encodeURIComponent(req.id)}&bilt_claimed=${req.itemType}`,
      sessionCancel: home,
      sessionExpired: home,
    },
  }
}

function sessionData(body: unknown): Record<string, unknown> {
  const data = (body as { data?: unknown } | null)?.data
  if (typeof data !== 'object' || data === null) throw new BiltUpstreamError('session')
  return data as Record<string, unknown>
}

function launchExpired(session: Record<string, unknown>): boolean {
  if (session.launchCodeExpiresAt === undefined) return false
  const expiry = typeof session.launchCodeExpiresAt === 'string' ? Date.parse(session.launchCodeExpiresAt) : NaN
  if (!Number.isFinite(expiry)) throw new BiltUpstreamError('launch')
  return expiry <= Date.now()
}

export async function createBiltCheckout(body: unknown, env: BiltCheckoutEnv, fetchFn: typeof fetch = fetch): Promise<Response> {
  if (!hasCredentials(env)) return reply(500, { error: 'Bilt Checkout is not configured' })
  const req = parseRequest(body)
  if (!req) return reply(400, { error: 'Expected { itemType: "drop" | "crawl", id, title }' })
  try {
    const token = await mintToken(env, fetchFn)
    const init = {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'idempotency-key': crypto.randomUUID(), 'content-type': 'application/json' },
      body: JSON.stringify(sessionBody(req, env.siteOrigin)),
    }
    const create = async () => sessionData(await callBilt(fetchFn, 'create', `${env.apiUrl || DEFAULT_API_URL}${SESSIONS_PATH}`, init))
    let created = await create()
    const { sessionId } = created
    // Before handing off to the browser, an unused OPEN launch can be renewed once with the same key and body.
    if (launchExpired(created)) {
      if (created.status !== 'OPEN') throw new BiltUpstreamError('launch')
      created = await create()
      if (created.sessionId !== sessionId || created.status !== 'OPEN' || launchExpired(created)) {
        throw new BiltUpstreamError('launch')
      }
    }
    const { launchCode } = created
    if (typeof sessionId !== 'string' || !UUID_RE.test(sessionId) || typeof launchCode !== 'string' || !launchCode) {
      throw new BiltUpstreamError('create')
    }
    const session: BiltCheckoutSession = {
      sessionId,
      checkoutUrl: `${CHECKOUT_PAGE}/${sessionId}#launchCode=${encodeURIComponent(launchCode)}`,
    }
    return reply(200, session)
  } catch (err) {
    if (err instanceof BiltUpstreamError) return reply(502, { error: 'Bilt Checkout is unavailable' })
    throw err
  }
}

export async function getBiltCheckoutStatus(
  sessionId: string, env: BiltCheckoutEnv, fetchFn: typeof fetch = fetch,
  expected?: { itemType: string | null; id: string | null },
): Promise<Response> {
  if (!hasCredentials(env)) return reply(500, { error: 'Bilt Checkout is not configured' })
  if (!UUID_RE.test(sessionId)) return reply(400, { error: 'Invalid sessionId' })
  if (expected && ((expected.itemType !== 'drop' && expected.itemType !== 'crawl') || !isText(expected.id, MAX_ID))) {
    return reply(400, { error: 'Invalid checkout item' })
  }
  try {
    const token = await mintToken(env, fetchFn)
    const read = await callBilt(fetchFn, 'status', `${env.apiUrl || DEFAULT_API_URL}${SESSIONS_PATH}/${sessionId}`, {
      headers: { authorization: `Bearer ${token}` },
    })
    const { status, sessionId: returnedId, orderId } = sessionData(read)
    if (typeof status !== 'string' || returnedId !== sessionId) throw new BiltUpstreamError('status')
    if (!expected) return reply(200, { status })
    // Only the authenticated session read echoes our order ID. The redirect carries Bilt's internal ID.
    if (typeof orderId !== 'string' || !/_\d{13}$/.test(orderId)) throw new BiltUpstreamError('order')
    if (orderId.slice(0, orderId.lastIndexOf('_')) !== `flyer_${expected.itemType}_${expected.id}`) {
      return reply(409, { error: 'Checkout item mismatch' })
    }
    return reply(200, { status, matched: true })
  } catch (err) {
    if (err instanceof BiltUpstreamError) return reply(502, { error: 'Bilt Checkout is unavailable' })
    throw err
  }
}
