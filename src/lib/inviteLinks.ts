const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function inviteUrl(flyerId: string, code: string, origin: string): string {
  if (!UUID.test(flyerId) || !UUID.test(code)) throw new Error('Invalid invitation')
  const url = new URL('/', origin)
  url.searchParams.set('flyer', flyerId)
  url.searchParams.set('invite', code)
  return url.href
}

// Consume even invalid codes. Replace the browser URL with this sanitized URL before navigation.
export function parseInviteLink(url: URL): { flyerId: string; code: string } | null {
  const q = url.searchParams
  if (!q.has('invite')) return null
  const codes = q.getAll('invite')
  q.delete('invite')
  if (['crawl', 'bilt_claimed', 'sessionId', 'orderId'].some((key) => q.has(key))) return null
  const ids = q.getAll('flyer')
  if (ids.length !== 1 || codes.length !== 1 || !UUID.test(ids[0]) || !UUID.test(codes[0])) return null
  return { flyerId: ids[0], code: codes[0] }
}
