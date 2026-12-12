import assert from 'node:assert/strict'
import test from 'node:test'
import { handleBiltWebhook, signWebhook } from './biltWebhook.ts'

const secret = Buffer.from('test-secret').toString('base64')
const now = new Date('2026-12-12T20:00:00Z')
const ts = String(Math.floor(now.getTime() / 1000))

function request(event: unknown, opts: { sig?: string; ts?: string } = {}) {
  const body = JSON.stringify(event)
  const t = opts.ts ?? ts
  return new Request('http://x/api/bilt-webhook', {
    method: 'POST', body,
    headers: { 'webhook-id': 'msg_1', 'webhook-timestamp': t, 'webhook-signature': opts.sig ?? signWebhook(secret, 'msg_1', t, body) },
  })
}
function deps() {
  const calls: [string, unknown][] = []
  return { calls, rpc: async (fn: string, args: unknown) => { calls.push([fn, args]); return { data: 'completed', error: null } }, secret, now: () => now }
}

test('rejects bad signatures and stale timestamps with 401', async () => {
  const d = deps()
  const event = { type: 'checkout.session.completed', data: { sessionId: 's' } }
  assert.equal((await handleBiltWebhook(request(event, { sig: 'v1,AAAA' }), d)).status, 401)
  assert.equal((await handleBiltWebhook(request(event, { ts: String(Number(ts) - 600) }), d)).status, 401)
  assert.equal(d.calls.length, 0)
})

test('routes each session event to its idempotent RPC, and replays stay 200', async () => {
  const d = deps()
  for (const type of ['completed', 'completed', 'cancelled', 'expired', 'reversed']) {
    const res = await handleBiltWebhook(request({ type: `checkout.session.${type}`, data: { sessionId: 's' } }), d)
    assert.equal(res.status, 200)
  }
  assert.deepEqual(d.calls.map(([fn]) => fn), ['commit_drop_seat', 'commit_drop_seat', 'release_drop_seat', 'release_drop_seat', 'reverse_drop_seat'])
})

test('ignores unknown types and asks for a retry when storage fails', async () => {
  const d = deps()
  assert.deepEqual(await (await handleBiltWebhook(request({ type: 'other' }), d)).json(), { ignored: true })
  const failing = { ...d, rpc: async () => ({ data: null, error: { code: 'XX000' } }) }
  assert.equal((await handleBiltWebhook(request({ type: 'checkout.session.completed', data: { sessionId: 's' } }), failing)).status, 503)
})
