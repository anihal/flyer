// Seat holds around Bilt Checkout for capacity-capped drops (S6 W2).
// B4 order matching stays in biltCheckout.ts. This module only wraps session creation and confirmation.

export type RpcResult = { data: unknown; error: { code?: string; message?: string } | null }
export type Rpc = (fn: string, args: Record<string, unknown>) => Promise<RpcResult>

// Migration 0003 not applied yet: behave exactly like the pre-S6 Checkout.
function missingSchema(error: RpcResult['error']): boolean {
  return error?.code === 'PGRST202' || error?.code === '42883' || error?.code === '42P01'
}


export interface HoldDeps {
  rpc: Rpc
  resolveUser(): Promise<string | null>
  flyerId: string
  mint(): Promise<Response>
}

// Reserves a seat, mints the session, then binds the session to the hold. Releases the hold on any failure.
export async function withDropHold({ rpc, resolveUser, flyerId, mint }: HoldDeps): Promise<Response> {
  const probe = await rpc('drop_has_inventory', { p_flyer_id: flyerId })
  if (probe.error) {
    if (!missingSchema(probe.error)) console.error('bilt-checkout: inventory check failed')
    return mint()
  }
  if (probe.data !== true) return mint()
  // Only capped drops pay for the auth lookup.
  const userId = await resolveUser()
  if (!userId) return Response.json({ error: 'Sign in to claim a capped drop' }, { status: 401 })

  const reserved = await rpc('reserve_drop_seat', { p_flyer_id: flyerId, p_user_id: userId })
  if (reserved.error) return Response.json({ error: 'Seat hold unavailable' }, { status: 503 })
  const holdId = reserved.data
  if (typeof holdId !== 'string') return Response.json({ error: 'Sold out' }, { status: 409 })

  let res: Response
  try {
    res = await mint()
  } catch (err) {
    await rpc('release_drop_hold', { p_hold_id: holdId })
    throw err
  }
  if (!res.ok) {
    await rpc('release_drop_hold', { p_hold_id: holdId })
    return res
  }
  let body: { sessionId?: unknown } = {}
  try {
    body = await res.clone().json() as { sessionId?: unknown }
  } catch {
    // Falls through to release below.
  }
  const attached = typeof body.sessionId === 'string'
    ? await rpc('attach_drop_session', { p_hold_id: holdId, p_session_id: body.sessionId })
    : null
  if (!attached || attached.error || attached.data !== true) {
    await rpc('release_drop_hold', { p_hold_id: holdId })
    return Response.json({ error: 'Seat hold expired' }, { status: 409 })
  }
  return res
}

// Called after B4 confirms a matched COMPLETED drop session. Idempotent with the webhook path.
// Returns the seat outcome ('completed', 'oversold', 'reversed', 'unknown'), or null when unavailable.
export async function commitAfterConfirm(rpc: Rpc, sessionId: string): Promise<string | null> {
  const { data, error } = await rpc('commit_drop_seat', { p_session_id: sessionId })
  if (error && !missingSchema(error)) console.error('bilt-checkout: seat commit failed')
  return !error && typeof data === 'string' ? data : null
}
