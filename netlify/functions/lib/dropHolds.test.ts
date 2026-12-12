import assert from 'node:assert/strict'
import test from 'node:test'
import { commitAfterConfirm, withDropHold } from './dropHolds.ts'
import type { RpcResult } from './dropHolds.ts'

const SESSION = '11111111-2222-4333-8444-555555555555'
function fakeRpc(answers: Record<string, RpcResult>) {
  const calls: string[] = []
  const rpc = async (fn: string) => {
    calls.push(fn)
    return answers[fn] ?? { data: null, error: null }
  }
  return { rpc, calls }
}
const ok = () => Promise.resolve(Response.json({ sessionId: SESSION, checkoutUrl: 'u' }))

test('mints normally when the drop has no inventory or the schema is missing', async () => {
  const none = fakeRpc({ drop_has_inventory: { data: false, error: null } })
  assert.equal((await withDropHold({ rpc: none.rpc, resolveUser: async () => null, flyerId: 'f', mint: ok })).status, 200)
  assert.deepEqual(none.calls, ['drop_has_inventory'])
  const missing = fakeRpc({ drop_has_inventory: { data: null, error: { code: 'PGRST202' } } })
  assert.equal((await withDropHold({ rpc: missing.rpc, resolveUser: async () => null, flyerId: 'f', mint: ok })).status, 200)
})

test('holds, mints and attaches the session', async () => {
  const f = fakeRpc({
    drop_has_inventory: { data: true, error: null },
    reserve_drop_seat: { data: 'hold-1', error: null },
    attach_drop_session: { data: true, error: null },
  })
  const res = await withDropHold({ rpc: f.rpc, resolveUser: async () => 'u', flyerId: 'f', mint: ok })
  assert.equal(res.status, 200)
  assert.equal(((await res.json()) as { sessionId: string }).sessionId, SESSION)
  assert.deepEqual(f.calls, ['drop_has_inventory', 'reserve_drop_seat', 'attach_drop_session'])
})

test('rejects sold out drops and anonymous callers without minting', async () => {
  let minted = 0
  const mint = () => { minted++; return ok() }
  const sold = fakeRpc({ drop_has_inventory: { data: true, error: null }, reserve_drop_seat: { data: null, error: null } })
  assert.equal((await withDropHold({ rpc: sold.rpc, resolveUser: async () => 'u', flyerId: 'f', mint })).status, 409)
  const anon = fakeRpc({ drop_has_inventory: { data: true, error: null } })
  assert.equal((await withDropHold({ rpc: anon.rpc, resolveUser: async () => null, flyerId: 'f', mint })).status, 401)
  assert.equal(minted, 0)
})

test('releases the hold when Bilt fails or the session cannot attach', async () => {
  const base = { drop_has_inventory: { data: true, error: null }, reserve_drop_seat: { data: 'hold-1', error: null } }
  const bilt = fakeRpc(base)
  const res = await withDropHold({ rpc: bilt.rpc, resolveUser: async () => 'u', flyerId: 'f', mint: () => Promise.resolve(Response.json({}, { status: 502 })) })
  assert.equal(res.status, 502)
  assert.equal(bilt.calls.at(-1), 'release_drop_hold')
  const late = fakeRpc({ ...base, attach_drop_session: { data: false, error: null } })
  assert.equal((await withDropHold({ rpc: late.rpc, resolveUser: async () => 'u', flyerId: 'f', mint: ok })).status, 409)
  assert.equal(late.calls.at(-1), 'release_drop_hold')
  const thrown = fakeRpc(base)
  await assert.rejects(withDropHold({ rpc: thrown.rpc, resolveUser: async () => 'u', flyerId: 'f', mint: () => Promise.reject(new Error('net')) }))
  assert.equal(thrown.calls.at(-1), 'release_drop_hold')
})

test('commit after a confirmed redirect calls the idempotent commit and reports the seat', async () => {
  const f = fakeRpc({ commit_drop_seat: { data: 'oversold', error: null } })
  assert.equal(await commitAfterConfirm(f.rpc, SESSION), 'oversold')
  assert.deepEqual(f.calls, ['commit_drop_seat'])
  assert.equal(await commitAfterConfirm(fakeRpc({ commit_drop_seat: { data: null, error: { code: 'PGRST202' } } }).rpc, SESSION), null)
})

test('does not resolve the user for uncapped drops', async () => {
  let looked = 0
  const f = fakeRpc({ drop_has_inventory: { data: false, error: null } })
  await withDropHold({ rpc: f.rpc, resolveUser: async () => { looked++; return 'u' }, flyerId: 'f', mint: ok })
  assert.equal(looked, 0)
})
