// Checkout webhook receiver (S6 W2). Bilt webhooks need Bilt-side registration, which this project
// does not have (see decisions.md), so this follows the Standard Webhooks signature scheme as an
// unverified assumption: webhook-id, webhook-timestamp and webhook-signature ("v1,<base64 HMAC>").
// The redirect confirmation in biltCheckout.ts stays the source of truth. Both paths commit idempotently.
import { createHmac } from 'node:crypto'
import type { Rpc } from './dropHolds.ts'
import { safeEqual } from './neighborhoodOs.ts'

const TOLERANCE_S = 300
const MAX_BODY = 65_536

export function signWebhook(secret: string, id: string, timestamp: string, body: string): string {
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64')
  return `v1,${createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64')}`
}

export function verifyWebhook(secret: string, headers: Headers, body: string, now: Date): boolean {
  const id = headers.get('webhook-id')
  const ts = headers.get('webhook-timestamp')
  const sigs = headers.get('webhook-signature')
  if (!id || !ts || !sigs || !/^\d+$/.test(ts)) return false
  if (Math.abs(now.getTime() / 1000 - Number(ts)) > TOLERANCE_S) return false
  const expected = signWebhook(secret, id, ts, body)
  return sigs.split(' ').some((s) => safeEqual(s, expected))
}

const ROUTES: Record<string, string> = {
  'checkout.session.completed': 'commit_drop_seat',
  'checkout.session.cancelled': 'release_drop_seat',
  'checkout.session.expired': 'release_drop_seat',
  'checkout.session.reversed': 'reverse_drop_seat',
}

export async function handleBiltWebhook(req: Request, deps: { rpc: Rpc; secret?: string; now(): Date }): Promise<Response> {
  if (req.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 })
  if (!deps.secret) return Response.json({ error: 'Webhook not configured' }, { status: 500 })
  const raw = await req.text()
  if (raw.length > MAX_BODY || !verifyWebhook(deps.secret, req.headers, raw, deps.now())) {
    return Response.json({ error: 'Invalid signature' }, { status: 401 })
  }
  let event: { type?: unknown; data?: { sessionId?: unknown } }
  try {
    event = JSON.parse(raw)
  } catch {
    return Response.json({ error: 'Body must be JSON' }, { status: 400 })
  }
  const fn = typeof event.type === 'string' ? ROUTES[event.type] : undefined
  // Acknowledge other event types so the sender stops retrying them.
  if (!fn) return Response.json({ ignored: true })
  const sessionId = event.data?.sessionId
  if (typeof sessionId !== 'string' || !sessionId || sessionId.length > 100) return Response.json({ error: 'Missing sessionId' }, { status: 400 })
  const { data, error } = await deps.rpc(fn, { p_session_id: sessionId })
  // A 5xx asks the sender to retry later. Every RPC is idempotent on the session ID.
  if (error) return Response.json({ error: 'Seat storage unavailable' }, { status: 503 })
  return Response.json({ result: data })
}
