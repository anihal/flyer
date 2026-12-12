// Invite links: `?flyer=<id>&invite=<uuid>`. Ordinary Share links never carry a code (see share.ts).

export const INVITE_PARAM = 'invite'
const FLYER_PARAM = 'flyer'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const MAX_FLYER_ID = 200

export interface InviteLink { flyerId: string; code: string }

export function inviteShareUrl(flyerId: string, code: string, origin: string): string {
  return `${origin}/?${FLYER_PARAM}=${encodeURIComponent(flyerId)}&${INVITE_PARAM}=${encodeURIComponent(code)}`
}

// Both params must appear exactly once, so a tampered or doubled link never picks a code for the wrong card.
export function parseInviteLink(search: string): InviteLink | null {
  const q = new URLSearchParams(search)
  const flyers = q.getAll(FLYER_PARAM)
  const codes = q.getAll(INVITE_PARAM)
  if (flyers.length !== 1 || codes.length !== 1) return null
  const flyerId = flyers[0]
  const code = codes[0].toLowerCase()
  if (!flyerId || flyerId.length > MAX_FLYER_ID || !UUID_RE.test(code)) return null
  return { flyerId, code }
}

// Run after parsing, so the code never rides along to another card, a Checkout callback, or a crawl.
export function stripInviteParam(href: string): string {
  const url = new URL(href)
  url.searchParams.delete(INVITE_PARAM)
  return url.toString()
}
