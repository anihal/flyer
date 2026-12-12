// Invite links: `?flyer=<id>&invite=<uuid>`. Ordinary Share links never carry a code (see share.ts).

export const INVITE_PARAM = 'invite'
const FLYER_PARAM = 'flyer'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const MAX_FLYER_ID = 200

export interface InviteLink { flyerId: string; code: string }

export function inviteShareUrl(flyerId: string, code: string, origin: string): string {
  const url = new URL('/', origin)
  url.searchParams.set(FLYER_PARAM, flyerId)
  url.searchParams.set(INVITE_PARAM, code)
  return url.href
}

// Browser links use database UUIDs. The original query-string helpers also support opaque flyer IDs.
export function inviteUrl(flyerId: string, code: string, origin: string): string {
  if (!UUID_RE.test(flyerId.toLowerCase()) || !UUID_RE.test(code.toLowerCase())) throw new Error('Invalid invitation')
  return inviteShareUrl(flyerId, code, origin)
}

export function parseInviteLink(input: string | URL): InviteLink | null {
  const q = typeof input === 'string' ? new URLSearchParams(input) : input.searchParams
  const flyers = q.getAll(FLYER_PARAM)
  const codes = q.getAll(INVITE_PARAM)
  // Consume even invalid links before navigation can associate a code with another event.
  q.delete(INVITE_PARAM)
  if (flyers.length !== 1 || codes.length !== 1) return null
  if (['crawl', 'bilt_claimed', 'sessionId', 'orderId'].some(key => q.has(key))) return null
  const flyerId = flyers[0]
  const code = codes[0].toLowerCase()
  if (!flyerId.trim() || flyerId.length > MAX_FLYER_ID || !UUID_RE.test(code)) return null
  if (typeof input !== 'string' && !UUID_RE.test(flyerId.toLowerCase())) return null
  return { flyerId, code }
}

// Run after parsing, so the code never rides along to another card, a Checkout callback, or a crawl.
export function stripInviteParam(href: string): string {
  const url = new URL(href)
  url.searchParams.delete(INVITE_PARAM)
  return url.toString()
}
